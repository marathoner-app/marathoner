import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findInternalPlanRehearsalLeaks } from './check-internal-plan-rehearsal-boundary.mjs'

const temporaryDirectories = []

async function createBuild(contents) {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), 'marathoner-methodology-boundary-'),
  )
  temporaryDirectories.push(directory)
  await mkdir(path.join(directory, 'assets'))
  await writeFile(path.join(directory, 'assets', 'index.js'), contents)
  return directory
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  )
})

describe('methodology artifact build boundary', () => {
  it('keeps the provisional plan builder out of ordinary builds', async () => {
    const directory = await createBuild('Create plan proposal')

    await expect(findInternalPlanRehearsalLeaks(directory)).resolves.toEqual([
      expect.objectContaining({ forbiddenText: 'Create plan proposal' }),
    ])
  })

  it.each([
    { allowProvisionalPlanDogfood: true },
    { allowClosedBetaProvisionalMethodology: true },
  ])('allows the provisional plan builder at a private methodology boundary', async (flags) => {
    const directory = await createBuild('Create plan proposal')

    await expect(
      findInternalPlanRehearsalLeaks(directory, flags),
    ).resolves.toEqual([])
  })

  it('rejects the closed-beta manifest from an ordinary build', async () => {
    const directory = await createBuild(
      'closed-beta-provisional-methodology@0.2.0',
    )

    await expect(findInternalPlanRehearsalLeaks(directory)).resolves.toEqual([
      expect.objectContaining({
        forbiddenText: 'closed-beta-provisional-methodology@0.2.0',
      }),
    ])
  })

  it('allows the pinned manifest only at the closed-beta boundary', async () => {
    const directory = await createBuild(
      'closed-beta-provisional-methodology@0.2.0',
    )

    await expect(
      findInternalPlanRehearsalLeaks(directory, {
        allowClosedBetaProvisionalMethodology: true,
      }),
    ).resolves.toEqual([])
  })

  it('keeps development dogfood out of a closed-beta build', async () => {
    const directory = await createBuild(
      'Check recent training against the draft adjustment rules',
    )

    await expect(
      findInternalPlanRehearsalLeaks(directory, {
        allowClosedBetaProvisionalMethodology: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        forbiddenText:
          'Check recent training against the draft adjustment rules',
      }),
    ])
  })

  it('keeps the closed-beta manifest out of a dogfood build', async () => {
    const directory = await createBuild(
      'closed-beta-provisional-methodology@0.2.0',
    )

    await expect(
      findInternalPlanRehearsalLeaks(directory, {
        allowProvisionalPlanDogfood: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        forbiddenText: 'closed-beta-provisional-methodology@0.2.0',
      }),
    ])
  })

  it.each([{}, { allowProvisionalPlanDogfood: true }, { allowClosedBetaProvisionalMethodology: true }])(
    'keeps the three-day calendar and callable out of distributed builds', async (flags) => {
      const directory = await createBuild('internalThreeDayCalendar three-day-marathon@1 three-day-training-check@1 three-day-training-check@2 What fits before race day?')
      const leaks = await findInternalPlanRehearsalLeaks(directory, flags)
      expect(leaks.map(leak => leak.forbiddenText)).toEqual(['internalThreeDayCalendar', 'three-day-marathon@1', 'three-day-training-check@1', 'three-day-training-check@2', 'What fits before race day?'])
    },
  )

  it.each([{}, { allowProvisionalPlanDogfood: true }, { allowClosedBetaProvisionalMethodology: true }])(
    'keeps the five-day opening, calendar and check-in out of distributed builds', async (flags) => {
      const markers = [
        'Five-day opening rehearsal', 'Five-day marathon calendar rehearsal',
        'Five-day Training Check rehearsal', 'five-day-training-check@1', 'five-day-controlled-stretches@1',
        'internalFiveDayAccountWeek', 'five-day-account-week@1',
        'internalFiveDayWednesdayEvidence', 'Review Wednesday in Training Check',
        'internalFiveDayWeekEvidence', 'Review week in Training Check',
        'internalFiveDayNextWeek',
      ]
      const directory = await createBuild(markers.join(' '))
      const leaks = await findInternalPlanRehearsalLeaks(directory, flags)
      expect(leaks.map(leak => leak.forbiddenText)).toEqual(markers)
    },
  )

  it('rejects a build that combines both private boundaries', async () => {
    const directory = await createBuild('ordinary build')

    await expect(
      findInternalPlanRehearsalLeaks(directory, {
        allowProvisionalPlanDogfood: true,
        allowClosedBetaProvisionalMethodology: true,
      }),
    ).rejects.toThrow('cannot allow both')
  })
})

it('admits personal training only in the paired iOS candidate and still excludes practice tools', async () => {
  const directory = await createBuild('testFlightRunnerWeek learn-to-run@1 two-day-foundation@1 internalTwoDayFoundation internalLearnToRun Save the 24-mile practice week')
  const general = await findInternalPlanRehearsalLeaks(directory, { allowClosedBetaProvisionalMethodology: true })
  expect(general.map(leak => leak.forbiddenText)).toEqual(expect.arrayContaining(['testFlightRunnerWeek', 'learn-to-run@1', 'two-day-foundation@1']))
  const paired = await findInternalPlanRehearsalLeaks(directory, { pairedRunnerIos: true, allowClosedBetaProvisionalMethodology: true })
  expect(paired.map(leak => leak.forbiddenText)).toEqual(['internalLearnToRun', 'internalTwoDayFoundation', 'Save the 24-mile practice week'])
})

it('admits the personal calendars only in dedicated beta clients and rejects all practice endpoints', async () => {
  const controls = ['beta-959-beginner', 'beta-959-established', 'beta-967-two-day', 'testFlightRunnerWeek', 'internalLearnToRun', 'internalFirstBaseWeek', 'internalReturnWeek',
    'internalTwoDayFoundation', 'internalThreeDayCalendar', 'internalFourDayTraining', 'internalFourToFive',
    'internalSevenDayMaintenance', 'internalFuturePlanGoal', 'internalFiveDayMarathon', 'internalFiveDayAccountWeek',
    'internalFiveDayNextWeek', 'internalFiveDayWeekEvidence', 'Save the 24-mile practice week', 'Development plan rehearsals']
  const directory = await createBuild(['founding-training@1', 'learn-to-run@1', 'three-day-marathon@1', ...controls].join(' '))
  const leaks = await findInternalPlanRehearsalLeaks(directory, { foundingRunners: true, allowClosedBetaProvisionalMethodology: true })
  expect(leaks.map(leak => leak.forbiddenText).sort()).toEqual(controls.sort())
  await expect(findInternalPlanRehearsalLeaks(directory, { foundingRunners: true })).rejects.toThrow('dedicated closed-beta')
  expect((await findInternalPlanRehearsalLeaks(directory)).map(l => l.forbiddenText)).toContain('founding-training@1')
})
