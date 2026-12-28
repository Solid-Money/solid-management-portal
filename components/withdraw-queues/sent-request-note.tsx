/**
 * What a confirmation shows once its answer was lost: the request exactly as
 * sent, which Confirm resends unchanged under the same action id.
 */
export default function SentRequestNote({ summary }: { summary: string[] }) {
  return (
    <div className="space-y-2 text-sm text-gray-700">
      <p className="text-amber-800">
        The answer to this request was lost, so it may already have gone
        through. Confirm resends exactly this request, which the backend runs
        at most once; the page&apos;s current figures are not used.
      </p>
      <ul className="list-disc pl-5">
        {summary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
