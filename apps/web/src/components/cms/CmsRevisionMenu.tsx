import { History } from "lucide-react";

type Revision = {
  id: string;
  revision: number;
  created_at: string;
};

type Props = {
  revisions: Revision[];
  loading: boolean;
  open: boolean;
  onToggle: () => void;
  onRestore: (_revision: number) => void;
};

export function CmsRevisionMenu({
  revisions,
  loading,
  open,
  onToggle,
  onRestore,
}: Props) {
  return (
    <div className="relative">
      <button
        type="button"
        className="grid size-8 place-items-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        onClick={onToggle}
        aria-expanded={open}
        aria-label="Revisions"
        title="Revisions"
      >
        <span className="relative">
          <History className="size-3.5" />
          <span className="absolute -right-2 -top-2 text-[8px] font-semibold leading-none text-slate-400">
            {revisions.length}
          </span>
        </span>
      </button>
      {open ? (
        <div className="absolute left-0 top-9 z-40 w-72 rounded border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Revisions
            </span>
            <span className="text-[10px] text-slate-400">{revisions.length}</span>
          </div>
          {loading ? (
            <p className="px-2 py-3 text-xs text-slate-500">Loading revisions...</p>
          ) : null}
          {!loading && !revisions.length ? (
            <p className="px-2 py-3 text-xs text-slate-500">No saved revisions.</p>
          ) : null}
          {!loading && revisions.length ? (
            <div className="max-h-64 overflow-y-auto py-1">
              {revisions.map((revision) => (
                <button
                  key={revision.id}
                  type="button"
                  onClick={() => onRestore(revision.revision)}
                  className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-xs hover:bg-slate-50"
                >
                  <span className="text-slate-700">Revision {revision.revision}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(revision.created_at).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
