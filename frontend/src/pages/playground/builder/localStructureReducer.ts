/*
 * (C) 2026. - Rafael Urben
 */

import type {
  MeterChangeDto,
  PauseRuleDto,
  PieceStructureDto,
  RepeatRuleDto,
  TempoEventDto,
} from "@/api/generated/openapi";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import {
  compareMusicalPosition,
  getMeterAtBar,
} from "@/service/metronomeUtils.ts";
import { createEmptyBar, reconcileBarsWithStructure } from "./scoreUtils.ts";
import type { ScoreBar } from "./types.ts";

export interface PlaygroundScoreState {
  structure: PieceStructureDto;
  bars: ScoreBar[];
}

function sortMeterChanges(list: MeterChangeDto[]): MeterChangeDto[] {
  return [...list].sort((a, b) => a.startBar - b.startBar);
}

function sortTempoEvents(list: TempoEventDto[]): TempoEventDto[] {
  return [...list].sort((a, b) =>
    compareMusicalPosition(a.startBar, a.startBeat, b.startBar, b.startBeat),
  );
}

function sortRepeatRules(list: RepeatRuleDto[]): RepeatRuleDto[] {
  return [...list].sort(
    (a, b) => a.startBar - b.startBar || b.endBar - a.endBar,
  );
}

function sortPauseRules(list: PauseRuleDto[]): PauseRuleDto[] {
  return [...list].sort(
    (a, b) => a.afterBar - b.afterBar || (a.onPass ?? 0) - (b.onPass ?? 0),
  );
}

function shiftBarNumberOnInsert(
  bar: number,
  atBar: number,
  count: number,
): number {
  return bar >= atBar ? bar + count : bar;
}

function shiftBarNumberOnDelete(
  bar: number,
  atBar: number,
  count: number,
): number | null {
  const deleteEnd = atBar + count - 1;
  if (bar >= atBar && bar <= deleteEnd) {
    return null;
  }
  return bar > deleteEnd ? bar - count : bar;
}

/**
 * Pure client-side reducer that applies `PieceStructureCommandRequestDto` commands
 * locally (no backend) while keeping `bars` reconciled with the structure.
 */
export function applyLocalStructureCommand(
  state: PlaygroundScoreState,
  command: PieceStructureCommandRequestDto,
): PlaygroundScoreState {
  const { structure, bars } = state;
  const nextVersion = structure.version + 1;

  switch (command.commandType) {
    case "SET_TOTAL_BARS": {
      const totalBars = Math.max(1, command.totalBars);
      const nextStructure: PieceStructureDto = {
        ...structure,
        version: nextVersion,
        totalBars,
        meterChanges: structure.meterChanges.filter(
          (mc) => mc.startBar <= totalBars,
        ),
        tempoEvents: structure.tempoEvents.filter(
          (te) => te.startBar <= totalBars,
        ),
        repeatRules: structure.repeatRules.filter(
          (rr) => rr.endBar <= totalBars,
        ),
        pauseRules: structure.pauseRules.filter(
          (pr) => pr.afterBar <= totalBars,
        ),
      };
      return {
        structure: nextStructure,
        bars: reconcileBarsWithStructure(bars, nextStructure),
      };
    }

    case "INSERT_BARS": {
      const { atBar, count } = command;
      const totalBars = structure.totalBars + count;
      const nextMeterChanges = sortMeterChanges(
        structure.meterChanges.map((mc) => ({
          ...mc,
          startBar:
            mc.startBar === 1
              ? 1
              : shiftBarNumberOnInsert(mc.startBar, atBar, count),
        })),
      );
      const nextTempoEvents = sortTempoEvents(
        structure.tempoEvents.map((te) => ({
          ...te,
          startBar:
            te.startBar === 1 && te.startBeat === 1 && te.type === "SET"
              ? 1
              : shiftBarNumberOnInsert(te.startBar, atBar, count),
          endBar:
            te.endBar != null
              ? shiftBarNumberOnInsert(te.endBar, atBar, count)
              : te.endBar,
        })),
      );
      const nextRepeatRules = sortRepeatRules(
        structure.repeatRules.map((rr) => ({
          ...rr,
          startBar: shiftBarNumberOnInsert(rr.startBar, atBar, count),
          endBar: shiftBarNumberOnInsert(rr.endBar, atBar, count),
          voltas: (rr.voltas ?? []).map((v) => ({
            ...v,
            startBar: shiftBarNumberOnInsert(v.startBar, atBar, count),
            endBar: shiftBarNumberOnInsert(v.endBar, atBar, count),
          })),
        })),
      );
      const nextPauseRules = sortPauseRules(
        structure.pauseRules.map((pr) => ({
          ...pr,
          afterBar: shiftBarNumberOnInsert(pr.afterBar, atBar, count),
        })),
      );

      const nextStructure: PieceStructureDto = {
        ...structure,
        version: nextVersion,
        totalBars,
        meterChanges: nextMeterChanges,
        tempoEvents: nextTempoEvents,
        repeatRules: nextRepeatRules,
        pauseRules: nextPauseRules,
      };

      const shiftedBars: ScoreBar[] = bars.map((b) => ({
        ...b,
        barNumber: shiftBarNumberOnInsert(b.barNumber, atBar, count),
      }));
      for (let i = 0; i < count; i++) {
        const barNum = atBar + i;
        const meter = getMeterAtBar(barNum, nextMeterChanges);
        shiftedBars.push(
          createEmptyBar(barNum, meter.numerator, meter.denominator),
        );
      }
      shiftedBars.sort((a, b) => a.barNumber - b.barNumber);

      return {
        structure: nextStructure,
        bars: reconcileBarsWithStructure(shiftedBars, nextStructure),
      };
    }

    case "DELETE_BARS": {
      const { atBar, count } = command;
      const totalBars = Math.max(1, structure.totalBars - count);

      const nextMeterChanges = sortMeterChanges(
        structure.meterChanges
          .map((mc) => {
            if (mc.startBar === 1) return mc;
            const shifted = shiftBarNumberOnDelete(mc.startBar, atBar, count);
            return shifted !== null ? { ...mc, startBar: shifted } : null;
          })
          .filter((mc): mc is MeterChangeDto => mc !== null),
      );

      const nextTempoEvents = sortTempoEvents(
        structure.tempoEvents
          .map((te) => {
            if (te.type === "SET" && te.startBar === 1 && te.startBeat === 1) {
              return te;
            }
            const shiftedStart = shiftBarNumberOnDelete(
              te.startBar,
              atBar,
              count,
            );
            if (shiftedStart === null) return null;
            const shiftedEnd =
              te.endBar != null
                ? shiftBarNumberOnDelete(te.endBar, atBar, count)
                : te.endBar;
            if (te.type === "RAMP" && shiftedEnd === null) return null;
            return {
              ...te,
              startBar: shiftedStart,
              endBar: shiftedEnd,
            };
          })
          .filter((te): te is TempoEventDto => te !== null),
      );

      const nextRepeatRules = sortRepeatRules(
        structure.repeatRules
          .map((rr): RepeatRuleDto | null => {
            const shiftedStart = shiftBarNumberOnDelete(
              rr.startBar,
              atBar,
              count,
            );
            const shiftedEnd = shiftBarNumberOnDelete(rr.endBar, atBar, count);
            if (
              shiftedStart === null ||
              shiftedEnd === null ||
              shiftedEnd < shiftedStart
            ) {
              return null;
            }
            return {
              ...rr,
              startBar: shiftedStart,
              endBar: shiftedEnd,
              voltas: (rr.voltas ?? [])
                .map((v) => {
                  const vs = shiftBarNumberOnDelete(v.startBar, atBar, count);
                  const ve = shiftBarNumberOnDelete(v.endBar, atBar, count);
                  if (vs === null || ve === null || ve < vs) return null;
                  return { ...v, startBar: vs, endBar: ve };
                })
                .filter((v): v is NonNullable<typeof v> => v !== null),
            };
          })
          .filter((rr): rr is RepeatRuleDto => rr !== null),
      );

      const nextPauseRules = sortPauseRules(
        structure.pauseRules
          .map((pr) => {
            const shifted = shiftBarNumberOnDelete(pr.afterBar, atBar, count);
            return shifted !== null ? { ...pr, afterBar: shifted } : null;
          })
          .filter((pr): pr is PauseRuleDto => pr !== null),
      );

      const nextStructure: PieceStructureDto = {
        ...structure,
        version: nextVersion,
        totalBars,
        meterChanges: nextMeterChanges,
        tempoEvents: nextTempoEvents,
        repeatRules: nextRepeatRules,
        pauseRules: nextPauseRules,
      };

      const remainingBars = bars
        .map((b) => {
          const shifted = shiftBarNumberOnDelete(b.barNumber, atBar, count);
          return shifted !== null ? { ...b, barNumber: shifted } : null;
        })
        .filter((b): b is ScoreBar => b !== null);

      return {
        structure: nextStructure,
        bars: reconcileBarsWithStructure(remainingBars, nextStructure),
      };
    }

    case "UPSERT_METER_CHANGE": {
      const id = command.id ?? crypto.randomUUID();
      const updated: MeterChangeDto = {
        id,
        startBar: command.startBar,
        numerator: command.numerator,
        denominator: command.denominator,
        beatPattern: command.beatPattern ?? null,
        bpmDisplayUnit: command.bpmDisplayUnit ?? null,
      };
      const filtered = structure.meterChanges.filter(
        (mc) => mc.id !== id && mc.startBar !== command.startBar,
      );
      const nextStructure: PieceStructureDto = {
        ...structure,
        version: nextVersion,
        totalBars: Math.max(structure.totalBars, command.startBar),
        meterChanges: sortMeterChanges([...filtered, updated]),
      };
      return {
        structure: nextStructure,
        bars: reconcileBarsWithStructure(bars, nextStructure),
      };
    }

    case "REMOVE_METER_CHANGE": {
      const nextMeterChanges = structure.meterChanges.filter(
        (mc) => mc.id !== command.id || mc.startBar === 1,
      );
      const nextStructure: PieceStructureDto = {
        ...structure,
        version: nextVersion,
        meterChanges: nextMeterChanges,
      };
      return {
        structure: nextStructure,
        bars: reconcileBarsWithStructure(bars, nextStructure),
      };
    }

    case "UPSERT_TEMPO_EVENT": {
      const id = command.id ?? crypto.randomUUID();
      const updated: TempoEventDto = {
        id,
        type: command.type,
        startBar: command.startBar,
        startBeat: command.startBeat,
        endBar: command.endBar ?? null,
        endBeat: command.endBeat ?? null,
        startBpm: command.startBpm ?? null,
        targetBpm: command.targetBpm,
        curve: command.curve ?? null,
        label: command.label ?? null,
      };
      const filtered = structure.tempoEvents.filter((te) => te.id !== id);
      return {
        structure: {
          ...structure,
          version: nextVersion,
          tempoEvents: sortTempoEvents([...filtered, updated]),
        },
        bars,
      };
    }

    case "REMOVE_TEMPO_EVENT": {
      return {
        structure: {
          ...structure,
          version: nextVersion,
          tempoEvents: structure.tempoEvents.filter(
            (te) =>
              te.id !== command.id ||
              (te.type === "SET" && te.startBar === 1 && te.startBeat === 1),
          ),
        },
        bars,
      };
    }

    case "UPSERT_REPEAT_RULE": {
      const id = command.id ?? crypto.randomUUID();
      const updated: RepeatRuleDto = {
        id,
        startBar: command.startBar,
        endBar: command.endBar,
        repeatCount: command.repeatCount,
        voltas: command.voltas ?? [],
      };
      const filtered = structure.repeatRules.filter((rr) => rr.id !== id);
      return {
        structure: {
          ...structure,
          version: nextVersion,
          repeatRules: sortRepeatRules([...filtered, updated]),
        },
        bars,
      };
    }

    case "REMOVE_REPEAT_RULE": {
      return {
        structure: {
          ...structure,
          version: nextVersion,
          repeatRules: structure.repeatRules.filter(
            (rr) => rr.id !== command.id,
          ),
        },
        bars,
      };
    }

    case "UPSERT_PAUSE_RULE": {
      const id = command.id ?? crypto.randomUUID();
      const updated: PauseRuleDto = {
        id,
        afterBar: command.afterBar,
        onPass: command.onPass ?? null,
      };
      const filtered = structure.pauseRules.filter((pr) => pr.id !== id);
      return {
        structure: {
          ...structure,
          version: nextVersion,
          pauseRules: sortPauseRules([...filtered, updated]),
        },
        bars,
      };
    }

    case "REMOVE_PAUSE_RULE": {
      return {
        structure: {
          ...structure,
          version: nextVersion,
          pauseRules: structure.pauseRules.filter((pr) => pr.id !== command.id),
        },
        bars,
      };
    }

    default:
      return state;
  }
}
