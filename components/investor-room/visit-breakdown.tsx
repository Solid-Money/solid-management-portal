"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatSeconds, sectionRows, slideRows } from "@/lib/investor-room";

const BAR_COLOR = "#4f46e5";

/**
 * Where the time went: seconds per slide as bars (every slide of the deck,
 * so a skipped one shows as a gap) and seconds per section of the data page.
 */
export function VisitBreakdown({
  slideSeconds,
  sectionSeconds,
  slideCount,
}: {
  slideSeconds: Record<string, number>;
  sectionSeconds: Record<string, number>;
  slideCount: number;
}) {
  const slides = slideRows(slideSeconds, slideCount);
  const sections = sectionRows(sectionSeconds);
  const anySlide = slides.some((row) => row.seconds > 0);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Time per slide</h3>
        {anySlide ? (
          <div className="mt-2 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slides} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="slide" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value: number) => formatSeconds(value)}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: "#eef2ff" }}
                  formatter={(value: number) => [formatSeconds(value), "Time"]}
                  labelFormatter={(label: string) => `Slide ${label}`}
                />
                <Bar dataKey="seconds" fill={BAR_COLOR} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm">
            No slide timings yet. They arrive as the investor moves through the deck.
          </p>
        )}
      </div>
      {sections.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Time per section</h3>
          <ul className="mt-2 divide-y divide-gray-100 text-sm">
            {sections.map((row) => (
              <li key={row.section} className="flex justify-between py-1.5">
                <span className="text-gray-700">{row.section}</span>
                <span className="font-medium text-gray-900 tabular-nums">
                  {formatSeconds(row.seconds)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
