import { describe, expect, it } from 'vitest'

import {
  PREPARE_CONFIRMATION,
  RESTORE_CONFIRMATION,
  assertActivationControl,
  createInitialActivationControl,
  createControlWrite,
  parseMinimumVersionArguments,
  raiseConfirmation,
  raiseMinimumAppProtocol,
  restoreMinimumAppProtocol,
} from './manage-minimum-client-version.mjs'

function control(overrides = {}) {
  return {
    schemaVersion: 'operator-activation-control@1',
    revision: 4,
    updatedAt: '2026-11-29T20:00:00.000Z',
    minimumAppProtocolVersion: 1,
    minimumCommandProtocolVersion: 1,
    capabilities: {
      generation: {
        enabled: true,
        approvedArtifactVersions: ['beta-rules@1.0.0'],
      },
      guidance: { enabled: false, approvedArtifactVersions: [] },
      adaptation: { enabled: false, approvedArtifactVersions: [] },
    },
    ...overrides,
  }
}

describe('minimum client-version manager', () => {
  it('requires the exact project and action-specific confirmations', () => {
    expect(
      parseMinimumVersionArguments([
        'prepare',
        '--project',
        'marathonerapp-beta',
        '--confirm',
        PREPARE_CONFIRMATION,
      ]),
    ).toEqual({
      action: 'prepare',
      minimum: undefined,
      projectId: 'marathonerapp-beta',
    })
    expect(
      parseMinimumVersionArguments([
        'raise',
        '--project',
        'marathonerapp-beta',
        '--minimum-app',
        '2',
        '--confirm',
        raiseConfirmation(2),
      ]),
    ).toEqual({
      action: 'raise',
      minimum: 2,
      projectId: 'marathonerapp-beta',
    })
    expect(
      parseMinimumVersionArguments([
        'restore',
        '--project',
        'marathonerapp-beta',
        '--confirm',
        RESTORE_CONFIRMATION,
      ]),
    ).toEqual({
      action: 'restore',
      minimum: undefined,
      projectId: 'marathonerapp-beta',
    })
    expect(() =>
      parseMinimumVersionArguments([
        'raise',
        '--project',
        'marathoner-d9bf9',
        '--minimum-app',
        '2',
        '--confirm',
        raiseConfirmation(2),
      ]),
    ).toThrow('expected "marathonerapp-beta"')
    expect(() =>
      parseMinimumVersionArguments([
        'raise',
        '--project',
        'marathonerapp-beta',
        '--minimum-app',
        '3',
        '--confirm',
        raiseConfirmation(3),
      ]),
    ).toThrow('supports only app protocol 2')
  })

  it('prepares a fail-closed revision-one control at the legacy minimum', () => {
    expect(
      createInitialActivationControl('2026-11-29T20:00:00.000Z'),
    ).toEqual({
      schemaVersion: 'operator-activation-control@1',
      revision: 1,
      updatedAt: '2026-11-29T20:00:00.000Z',
      minimumAppProtocolVersion: 1,
      minimumCommandProtocolVersion: 1,
      capabilities: {
        generation: { enabled: false, approvedArtifactVersions: [] },
        guidance: { enabled: false, approvedArtifactVersions: [] },
        adaptation: { enabled: false, approvedArtifactVersions: [] },
      },
    })
  })

  it('raises only the app minimum while preserving the complete control', () => {
    const current = control()
    const raised = raiseMinimumAppProtocol(
      current,
      2,
      '2026-11-29T20:01:00.000Z',
    )

    expect(raised).toEqual({
      ...current,
      revision: 5,
      updatedAt: '2026-11-29T20:01:00.000Z',
      minimumAppProtocolVersion: 2,
    })
    expect(() =>
      raiseMinimumAppProtocol(
        raised,
        2,
        '2026-11-29T20:02:00.000Z',
      ),
    ).toThrow('greater than the current minimum')
  })

  it('restores backed-up semantics with a monotonic revision and update time', () => {
    const backup = control()
    const raised = raiseMinimumAppProtocol(
      backup,
      2,
      '2026-11-29T20:01:00.000Z',
    )
    const restored = restoreMinimumAppProtocol(
      raised,
      backup,
      '2026-11-29T20:02:00.000Z',
    )

    expect(restored).toEqual({
      ...backup,
      revision: 6,
      updatedAt: '2026-11-29T20:02:00.000Z',
    })
  })

  it('creates a conditional Firestore write and rejects malformed controls', () => {
    const write = createControlWrite(
      'marathonerapp-beta',
      { updateTime: '2026-11-29T20:00:01.000Z' },
      control(),
    )
    expect(write).toMatchObject({
      currentDocument: { updateTime: '2026-11-29T20:00:01.000Z' },
      update: {
        fields: {
          minimumAppProtocolVersion: { integerValue: '1' },
          updatedAt: { stringValue: '2026-11-29T20:00:00.000Z' },
        },
      },
    })
    expect(
      createControlWrite(
        'marathonerapp-beta',
        null,
        createInitialActivationControl('2026-11-29T20:00:00.000Z'),
      ).currentDocument,
    ).toEqual({ exists: false })
    expect(() => assertActivationControl({ ...control(), revision: 0 })).toThrow(
      'invalid',
    )
  })
})
