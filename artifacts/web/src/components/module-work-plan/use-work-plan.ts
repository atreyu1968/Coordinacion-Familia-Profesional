import { useQueryClient } from "@tanstack/react-query";
import {
  getGetModuleWorkPlanQueryKey,
  useGetModuleWorkPlan,
  useOperateModuleWorkPlan,
  type ModuleWorkOperation,
  type ModuleWorkWorkspace,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";

export function workPlanKey(moduleId: number, userId: number | null) {
  return [...getGetModuleWorkPlanQueryKey(moduleId), { userId }] as const;
}

export type EditBase = { revision: number; academicYear: string };

export function useWorkPlan(moduleId: number) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const queryKey = workPlanKey(moduleId, userId);
  const query = useGetModuleWorkPlan(moduleId, {
    query: {
      queryKey,
      enabled: !!userId && moduleId > 0,
      refetchInterval: 30_000,
      refetchOnWindowFocus: "always",
      refetchOnReconnect: "always",
    },
  });
  const mutation = useOperateModuleWorkPlan();

const operate = async (op: Omit<ModuleWorkOperation, "revision" | "academicYear">, base?: EditBase | { revision: number }) => {
    const ws = query.isError ? undefined : query.data;
    if (!ws) throw new Error("El plan no está cargado. Recarga e inténtalo de nuevo.");
    const revision = base?.revision ?? ws.revision;
    const academicYear = base && "academicYear" in base ? base.academicYear : ws.academicYear;
    if (academicYear !== ws.academicYear) {
      throw new Error(`El curso activo ha cambiado (${academicYear} a ${ws.academicYear}) mientras editabas. Tu borrador se conserva, pero no puede guardarse en el curso nuevo; cópialo o descártalo.`);
    }
    try {
      const next = await mutation.mutateAsync({ moduleId, data: { ...op, revision, academicYear } as ModuleWorkOperation });
      qc.setQueryData<ModuleWorkWorkspace>(queryKey, next);
      return next;
    } finally {
      void qc.invalidateQueries({ queryKey: getGetModuleWorkPlanQueryKey(moduleId) });
      void qc.invalidateQueries({ queryKey: ["/api/my-collaborative-work"] });
    }
  };

  // Never show stale data after a failed read.
  const data = query.isError ? undefined : query.data;
  return { query, data, operate, pending: mutation.isPending, userId };
}
