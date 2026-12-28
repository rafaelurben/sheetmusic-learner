/*
 * (C) 2026. - Rafael Urben
 */
import type {
  BpmDisplayUnit,
  TempoCurve,
  TempoEventType,
  VoltaDto,
} from "@/api/generated/openapi";

export type PieceStructureCommandRequestDto =
  | {
      commandType: "SET_TOTAL_BARS";
      expectedVersion: number;
      totalBars: number;
    }
  | {
      commandType: "INSERT_BARS";
      expectedVersion: number;
      atBar: number;
      count: number;
    }
  | {
      commandType: "DELETE_BARS";
      expectedVersion: number;
      atBar: number;
      count: number;
    }
  | {
      commandType: "UPSERT_SECTION";
      expectedVersion: number;
      id?: string;
      position?: number;
      name: string;
      startBar: number;
      endBar: number;
      scoreSheetId?: string | null;
      posX1?: number;
      posY1?: number;
      posX2?: number;
      posY2?: number;
    }
  | {
      commandType: "REMOVE_SECTION";
      expectedVersion: number;
      id: string;
    }
  | {
      commandType: "REORDER_SECTIONS";
      expectedVersion: number;
      sectionIds: string[];
    }
  | {
      commandType: "UPSERT_METER_CHANGE";
      expectedVersion: number;
      id?: string;
      startBar: number;
      numerator: number;
      denominator: number;
      beatPattern?: string | null;
      bpmDisplayUnit?: BpmDisplayUnit | null;
    }
  | {
      commandType: "REMOVE_METER_CHANGE";
      expectedVersion: number;
      id: string;
    }
  | {
      commandType: "UPSERT_TEMPO_EVENT";
      expectedVersion: number;
      id?: string;
      type: TempoEventType;
      startBar: number;
      startBeat: number;
      endBar?: number | null;
      endBeat?: number | null;
      startBpm?: number | null;
      targetBpm: number;
      curve?: TempoCurve | null;
      label?: string | null;
    }
  | {
      commandType: "REMOVE_TEMPO_EVENT";
      expectedVersion: number;
      id: string;
    }
  | {
      commandType: "UPSERT_REPEAT_RULE";
      expectedVersion: number;
      id?: string;
      startBar: number;
      endBar: number;
      repeatCount: number;
      voltas?: VoltaDto[];
    }
  | {
      commandType: "REMOVE_REPEAT_RULE";
      expectedVersion: number;
      id: string;
    }
  | {
      commandType: "UPSERT_PAUSE_RULE";
      expectedVersion: number;
      id?: string;
      afterBar: number;
      onPass?: number | null;
    }
  | {
      commandType: "REMOVE_PAUSE_RULE";
      expectedVersion: number;
      id: string;
    };
