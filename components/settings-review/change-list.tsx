import type { SettingChange } from "@/lib/setting-changes";

/** Each changed field, from → to; a list by what is added and removed. */
export function ChangeList({ changes }: { changes: SettingChange[] }) {
  return (
    <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 text-sm">
      {changes.map((change, index) => (
        <li key={`${change.label}-${index}`} className="px-3 py-2">
          <p className="font-medium text-gray-900">{change.label}</p>
          {change.from !== undefined || change.to !== undefined ? (
            <p className="break-words text-gray-600">
              <span className="text-gray-500">{change.from ?? "not set"}</span>
              <span aria-hidden> → </span>
              <span className="sr-only"> becomes </span>
              <span className="font-medium text-gray-900">
                {change.to ?? "not set"}
              </span>
            </p>
          ) : null}
          {change.added?.length ? (
            <p className="break-words text-emerald-700">
              Added: {change.added.join(", ")}
            </p>
          ) : null}
          {change.removed?.length ? (
            <p className="break-words text-red-700">
              Removed: {change.removed.join(", ")}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
