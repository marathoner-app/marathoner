import { assessmentForMatch } from "../domain/training/workoutOutcome";
import {
  createCompletedRunId,
  createDistanceMeters,
  createShoeId,
  validateCompletedRun,
  validateShoe,
  validateUserProfile,
  type CompletedRun,
  type CompletedRunId,
  type DateOnly,
  type PlannedWorkout,
  type Shoe,
  type ShoeId,
  type UserId,
  type UserProfile,
} from "../domain/training";
import type { DocumentStore, StoredDocument } from "./documentStore";
import type { PersistenceClock } from "./documentTrainingRepositories";
import { PersistenceError, toPersistenceError } from "./errors";
import {
  measureOperation,
  runCreationTimingNames,
  runUpdateTimingNames,
} from "./operationTiming";
import {
  completedRunFromDocument,
  completedRunToDocument,
  shoeFromDocument,
  shoeToDocument,
  userProfileFromDocument,
  userProfileToDocument,
} from "./firestore/converters";
import {
  profileDocumentPath,
  runDocumentPath,
  runsCollectionPath,
  shoeDocumentPath,
  shoesCollectionPath,
} from "./firestore/paths";
import type {
  CompletedRunRepository,
  CreateCompletedRunInput,
  CreateShoeInput,
  PlannedWorkoutRepository,
  ShoeRepository,
  TrainingRepositories,
  UpdateCompletedRunInput,
  UpdateShoeInput,
} from "./trainingRepositories";

async function safely<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toPersistenceError(error);
  }
}

function requireValidRun(run: CompletedRun): void {
  const issues = validateCompletedRun(run);

  if (issues.length > 0) {
    throw new PersistenceError(
      "invalid_data",
      issues.map((issue) => issue.message).join(" "),
    );
  }
}

function requireValidShoe(shoe: Shoe): void {
  const issues = validateShoe(shoe);

  if (issues.length > 0) {
    throw new PersistenceError(
      "invalid_data",
      issues.map((issue) => issue.message).join(" "),
    );
  }
}

function requireValidProfile(profile: UserProfile): void {
  const issues = validateUserProfile(profile);

  if (issues.length > 0) {
    throw new PersistenceError(
      "invalid_data",
      issues.map((issue) => issue.message).join(" "),
    );
  }
}

class DocumentShoeRepository implements ShoeRepository {
  constructor(
    private readonly store: DocumentStore,
    private readonly userId: UserId,
    private readonly clock: PersistenceClock,
  ) {}

  create(input: CreateShoeInput): Promise<Shoe> {
    return safely(async () => {
      const [profile, existingShoes] = await Promise.all([
        this.loadProfile(),
        this.list(),
      ]);
      const id = createShoeId(this.store.createId(shoesCollectionPath(this.userId)));
      const now = this.clock();
      const shoe: Shoe = {
        id,
        userId: this.userId,
        name: input.name,
        startingDistance: input.startingDistance ?? createDistanceMeters(0),
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      requireValidShoe(shoe);
      const becomesDefault =
        profile !== null &&
        profile.defaultShoeId === undefined &&
        existingShoes.every((existing) => existing.status !== "active");
      if (becomesDefault) {
        const updatedProfile: UserProfile = {
          ...profile,
          defaultShoeId: id,
          updatedAt: now,
        };
        requireValidProfile(updatedProfile);
        await this.store.setMany([
          {
            path: shoeDocumentPath(this.userId, id),
            data: shoeToDocument(shoe),
          },
          {
            path: profileDocumentPath(this.userId),
            data: userProfileToDocument(updatedProfile),
          },
        ]);
      } else {
        await this.store.set(
          shoeDocumentPath(this.userId, id),
          shoeToDocument(shoe),
        );
      }
      return shoe;
    });
  }

  get(id: ShoeId): Promise<Shoe | null> {
    return safely(async () => {
      const document = await this.store.get(shoeDocumentPath(this.userId, id));
      return document === null ? null : this.fromDocument(document);
    });
  }

  list(): Promise<Shoe[]> {
    return safely(async () => {
      const documents = await this.store.list(shoesCollectionPath(this.userId));
      return documents
        .map((document) => this.fromDocument(document))
        .sort((left, right) => left.name.localeCompare(right.name));
    });
  }

  setDefault(id: ShoeId): Promise<UserProfile> {
    return safely(async () => {
      const [shoe, profile] = await Promise.all([
        this.requireShoe(id),
        this.loadProfile(),
      ]);
      if (shoe.status !== "active") {
        throw new PersistenceError(
          "conflict",
          "Choose an active shoe as the default.",
        );
      }
      if (profile === null) {
        throw new PersistenceError(
          "not_found",
          "Create the runner profile before choosing a default shoe.",
        );
      }

      const updatedProfile: UserProfile = {
        ...profile,
        defaultShoeId: id,
        updatedAt: this.clock(),
      };
      requireValidProfile(updatedProfile);
      await this.store.set(
        profileDocumentPath(this.userId),
        userProfileToDocument(updatedProfile),
      );
      return updatedProfile;
    });
  }

  update(id: ShoeId, changes: UpdateShoeInput): Promise<Shoe> {
    return safely(async () => {
      const [existing, profile] = await Promise.all([
        this.requireShoe(id),
        this.loadProfile(),
      ]);
      const updatedAt = this.clock();
      const updated: Shoe = {
        ...existing,
        name: changes.name ?? existing.name,
        startingDistance: changes.startingDistance ?? existing.startingDistance,
        status: changes.status ?? existing.status,
        retiredOn:
          changes.retiredOn === null
            ? undefined
            : changes.retiredOn ?? existing.retiredOn,
        updatedAt,
      };

      requireValidShoe(updated);
      if (updated.status === "retired" && profile?.defaultShoeId === id) {
        const { defaultShoeId: _defaultShoeId, ...profileWithoutDefault } = profile;
        void _defaultShoeId;
        const updatedProfile: UserProfile = {
          ...profileWithoutDefault,
          updatedAt,
        };
        requireValidProfile(updatedProfile);
        await this.store.setMany([
          {
            path: shoeDocumentPath(this.userId, id),
            data: shoeToDocument(updated),
          },
          {
            path: profileDocumentPath(this.userId),
            data: userProfileToDocument(updatedProfile),
          },
        ]);
      } else {
        await this.store.set(
          shoeDocumentPath(this.userId, id),
          shoeToDocument(updated),
        );
      }
      return updated;
    });
  }

  retire(id: ShoeId, retiredOn: DateOnly): Promise<Shoe> {
    return this.update(id, { status: "retired", retiredOn });
  }

  permanentlyDelete(id: ShoeId): Promise<void> {
    return safely(async () => {
      const [, profile] = await Promise.all([
        this.requireShoe(id),
        this.loadProfile(),
      ]);
      if (profile?.defaultShoeId === id) {
        throw new PersistenceError(
          "conflict",
          "Choose another default shoe before deleting this one.",
        );
      }
      const runDocuments = await this.store.list(runsCollectionPath(this.userId));
      const isInUse = runDocuments
        .map((document) => completedRunFromDocument(document.id, document.data, this.userId))
        .some((run) => run.shoeId === id);

      if (isInUse) {
        throw new PersistenceError(
          "conflict",
          "A shoe associated with completed runs must be retired instead of deleted.",
        );
      }

      await this.store.delete(shoeDocumentPath(this.userId, id));
    });
  }

  private async requireShoe(id: ShoeId): Promise<Shoe> {
    const document = await this.store.get(shoeDocumentPath(this.userId, id));

    if (document === null) {
      throw new PersistenceError("not_found", "Shoe was not found.");
    }

    return this.fromDocument(document);
  }

  private async loadProfile(): Promise<UserProfile | null> {
    const document = await this.store.get(profileDocumentPath(this.userId));
    return document === null
      ? null
      : userProfileFromDocument(document.id, document.data, this.userId);
  }

  private fromDocument(document: StoredDocument): Shoe {
    return shoeFromDocument(document.id, document.data, this.userId);
  }
}

class DocumentCompletedRunRepository implements CompletedRunRepository {
  constructor(
    private readonly store: DocumentStore,
    private readonly userId: UserId,
    private readonly workouts: PlannedWorkoutRepository,
    private readonly shoes: ShoeRepository,
    private readonly clock: PersistenceClock,
  ) {}

  create(input: CreateCompletedRunInput): Promise<CompletedRun> {
    return safely(() =>
      measureOperation(runCreationTimingNames.total, async () => {
        const id = createCompletedRunId(
          this.store.createId(runsCollectionPath(this.userId)),
        );
        const now = this.clock();
        const run: CompletedRun = {
          ...input,
          id,
          userId: this.userId,
          createdAt: now,
          updatedAt: now,
        };

        requireValidRun(run);
        await measureOperation(runCreationTimingNames.associations, () =>
          this.requireAssociations(run),
        );
        await measureOperation(runCreationTimingNames.writeAcknowledgement, () =>
          this.store.set(
            runDocumentPath(this.userId, id),
            completedRunToDocument(run),
          ),
        );
        return run;
      }),
    );
  }

  get(id: CompletedRunId): Promise<CompletedRun | null> {
    return safely(async () => {
      const document = await this.store.get(runDocumentPath(this.userId, id));
      return document === null ? null : this.fromDocument(document);
    });
  }

  list(): Promise<CompletedRun[]> {
    return safely(async () => {
      const documents = await this.store.list(runsCollectionPath(this.userId));
      return documents
        .map((document) => this.fromDocument(document))
        .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
    });
  }

  update(id: CompletedRunId, changes: UpdateCompletedRunInput): Promise<CompletedRun> {
    return safely(() =>
      measureOperation(runUpdateTimingNames.total, async () => {
        const existing = await measureOperation(
          runUpdateTimingNames.existingRead,
          () => this.requireRun(id),
        );
        const updated: CompletedRun = {
          ...existing,
          workoutAssessment: assessmentForMatch(existing,
            changes.plannedWorkoutPlanId === undefined ? existing.plannedWorkoutPlanId : changes.plannedWorkoutPlanId,
            changes.plannedWorkoutId === undefined ? existing.plannedWorkoutId : changes.plannedWorkoutId, changes.workoutAssessment),
          plannedWorkoutPlanId:
            changes.plannedWorkoutPlanId === null
              ? undefined
              : changes.plannedWorkoutPlanId ?? existing.plannedWorkoutPlanId,
          plannedWorkoutId:
            changes.plannedWorkoutId === null
              ? undefined
              : changes.plannedWorkoutId ?? existing.plannedWorkoutId,
          shoeId:
            changes.shoeId === null ? undefined : changes.shoeId ?? existing.shoeId,
          startedAt: changes.startedAt ?? existing.startedAt,
          timeZone: changes.timeZone ?? existing.timeZone,
          distance: changes.distance ?? existing.distance,
          duration: changes.duration ?? existing.duration,
          perceivedEffort:
            changes.perceivedEffort === null
              ? undefined
              : changes.perceivedEffort ?? existing.perceivedEffort,
          unusualPain:
            changes.unusualPain === null
              ? undefined
              : changes.unusualPain ?? existing.unusualPain,
          notes: changes.notes === null ? undefined : changes.notes ?? existing.notes,
          updatedAt: this.clock(),
        };

        requireValidRun(updated);
        await measureOperation(runUpdateTimingNames.associations, () =>
          this.requireAssociations(updated, existing),
        );
        await measureOperation(runUpdateTimingNames.writeAcknowledgement, () =>
          this.store.set(
            runDocumentPath(this.userId, id),
            completedRunToDocument(updated),
          ),
        );
        return updated;
      }),
    );
  }

  delete(id: CompletedRunId): Promise<void> {
    return safely(() => this.store.delete(runDocumentPath(this.userId, id)));
  }

  private async requireAssociations(
    run: CompletedRun,
    existing?: CompletedRun,
  ): Promise<void> {
    const workoutAssociationChanged =
      existing === undefined ||
      run.plannedWorkoutPlanId !== existing.plannedWorkoutPlanId ||
      run.plannedWorkoutId !== existing.plannedWorkoutId;

    if (
      workoutAssociationChanged &&
      run.plannedWorkoutPlanId !== undefined &&
      run.plannedWorkoutId !== undefined
    ) {
      const workout = await this.workouts.get(
        run.plannedWorkoutPlanId,
        run.plannedWorkoutId,
      );
      this.requireAssociation(workout, "Planned workout was not found.");
    }

    const shoeAssociationChanged =
      existing === undefined || run.shoeId !== existing.shoeId;

    if (shoeAssociationChanged && run.shoeId !== undefined) {
      const shoe = await this.shoes.get(run.shoeId);
      this.requireAssociation(shoe, "Shoe was not found.");
    }
  }

  private requireAssociation(
    value: PlannedWorkout | Shoe | null,
    message: string,
  ): void {
    if (value === null) {
      throw new PersistenceError("not_found", message);
    }
  }

  private async requireRun(id: CompletedRunId): Promise<CompletedRun> {
    const document = await this.store.getCachedOrServer(
      runDocumentPath(this.userId, id),
    );

    if (document === null) {
      throw new PersistenceError("not_found", "Completed run was not found.");
    }

    return this.fromDocument(document);
  }

  private fromDocument(document: StoredDocument): CompletedRun {
    return completedRunFromDocument(document.id, document.data, this.userId);
  }
}

export function createDocumentRunAndShoeRepositories(
  store: DocumentStore,
  userId: UserId,
  workouts: PlannedWorkoutRepository,
  clock: PersistenceClock,
): Pick<
  TrainingRepositories,
  "runs" | "shoes"
> {
  const shoes = new DocumentShoeRepository(store, userId, clock);

  return {
    shoes,
    runs: new DocumentCompletedRunRepository(
      store,
      userId,
      workouts,
      shoes,
      clock,
    ),
  };
}
