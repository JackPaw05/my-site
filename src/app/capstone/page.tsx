import { ComingSoon } from "@/components/ComingSoon";
import type { DagNode } from "@/lib/capstone-helpers";
import { loadLatest } from "@/lib/capstone-store";
import { simulateAll } from "@/lib/capstone-simulate";

export const metadata = { title: "Capstone" };

// Re-render on every request so the report shows the answer just saved,
// not a cached copy from before the decision service ran.
export const dynamic = "force-dynamic";

export default async function CapstonePage() {
  const latest = await loadLatest();

  if (!latest) {
    return (
      <ComingSoon
        lane={5}
        title="Capstone: Live Decision Service"
        description="A full advocacy report on a decision domain I choose (staffing, inventory, pricing, or channels). Built after Lane 5."
      />
    );
  }

  const { probe, answer } = latest;
  const results = simulateAll(probe);
  const chosen = probe.candidates.find((c) => c.id === answer.action) ?? probe.candidates[0];
  const outcome = answer.outcomes[answer.action];
  const weeks = results ? (results[chosen.id]?.length ?? 0) : 0;

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
        Lane 5 · live decision service
      </p>
      <h1 className="mt-3 text-4xl font-bold">{chosen.label}</h1>
      {/* TODO(yours): your recommendation, in a sentence the bakery owner can read. */}
      <p className="mt-4 max-w-prose italic text-muted" data-capstone="recommendation">
        I would recommend baking 76 loaves of bread every day next for next week. Doing so, you should expect to make roughly $1,310 in profit for the week, with only about a 4% chance of you making less than your desired goal of $1,220.
      </p>
      <ul className="mt-6 space-y-1 text-lg">
        <li>
          Option id:{" "}
          <strong data-capstone="action" className="text-accent">
            {answer.action}
          </strong>
        </li>
        <li>
          Typical weekly profit:{" "}
          <strong data-capstone="typical-result" className="text-accent">
            {dollars(outcome.typical)}
          </strong>
        </li>
        <li>
          Chance of falling short:{" "}
          <strong data-capstone="chance-short" className="text-accent">
            {`${(outcome.chanceShort * 100).toFixed(1)}%`}
          </strong>
        </li>
      </ul>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">{weeks.toLocaleString("en-US")} simulated weeks</h2>
        {results ? (
          <ProfitHistograms
            candidates={probe.candidates}
            results={results}
            atLeast={probe.limit.atLeast}
            action={answer.action}
          />
        ) : (
          <p className="mt-4 text-muted">The simulation has no results yet.</p>
        )}
        {/* TODO(yours): what the two histograms and the minimum-profit line show. */}
        <p className="mt-3 max-w-prose italic text-muted"> While baking 89 loaves each day has the possibility of making more money, it also comes with an increased chance of you missing your profit goal for the week. So instead by baking 76 loaves, you give up roughly $14 in weekly profit, but giving you a better chance of achieving your $1,220 profit goal for the week. </p>
      </section>

      {/* TODO(yours): how sure the owner can be. The grader requires a number in this paragraph. */}
      <p className="mt-10 max-w-prose italic text-muted" data-capstone="uncertainty">
        So by baking 76 loaves daily, you should expect to make anywhere between $1,226 and $1,330 most of the time. Though if you end up baking 89 loaves daily, you should expect to make anywhere between $1,212 and $1,344 most of the time. So while baking more bread gives you an opportunity to make more money, it also increases your chances of missing your weelky profit goal. This means that you should play it safe and stick to baking 76 loaves weekly.
      </p>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">Loaves customers wanted on past days</h2>
        <HistoryDots history={probe.history} />
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">How one week is worked out</h2>
        <RecipeDiagram nodes={probe.dag.nodes} edges={probe.dag.edges} />
      </section>
    </main>
  );
}

const BINS = 40;

function dollars(n: number): string {
  const rounded = Math.round(n);
  const body = Math.abs(rounded).toLocaleString("en-US");
  return rounded < 0 ? `-$${body}` : `$${body}`;
}

function rangeOf(series: number[][], atLeast: number): { lo: number; hi: number } {
  let lo = atLeast;
  let hi = atLeast;
  for (const values of series) {
    for (const v of values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (hi === lo) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.05;
  return { lo: lo - pad, hi: hi + pad };
}

function binCounts(values: number[], lo: number, hi: number): number[] {
  const counts = new Array<number>(BINS).fill(0);
  const span = hi - lo;
  for (const v of values) {
    let i = Math.floor(((v - lo) / span) * BINS);
    if (i < 0) i = 0;
    if (i >= BINS) i = BINS - 1;
    counts[i] += 1;
  }
  return counts;
}

function axisTicks(lo: number, hi: number): number[] {
  const span = hi - lo;
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / pow;
  const nice = fraction >= 7.5 ? 10 : fraction >= 3.5 ? 5 : fraction >= 1.5 ? 2 : 1;
  const step = nice * pow;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 0.001; v += step) ticks.push(v);
  return ticks;
}

function ProfitHistograms({
  candidates,
  results,
  atLeast,
  action,
}: {
  candidates: { id: string; label: string }[];
  results: Record<string, number[]>;
  atLeast: number;
  action: string;
}) {
  const series = candidates.map((c) => results[c.id] ?? []);
  const { lo, hi } = rangeOf(series, atLeast);
  const counts = series.map((values) => binCounts(values, lo, hi));
  const maxCount = Math.max(1, ...counts.flat());

  const width = 680;
  const margin = { l: 52, r: 16, t: 4, b: 28 };
  const plotW = width - margin.l - margin.r;
  const panelH = 124;
  const labelH = 22;
  // Space between the histograms for the minimum-profit label.
  const betweenH = 36;
  const plotTop = (index: number) =>
    margin.t + labelH + index * (panelH + betweenH + labelH);
  const height = plotTop(Math.max(candidates.length - 1, 0)) + panelH + margin.b;
  const xOf = (v: number) => margin.l + ((v - lo) / (hi - lo)) * plotW;
  const lineX = xOf(atLeast);
  const targetLabel = `Minimum ${dollars(atLeast)}`;
  const targetX = lineX + 8;
  const targetAnchor = targetX + 118 > margin.l + plotW ? "end" : "start";
  const targetTextX = targetAnchor === "end" ? lineX - 8 : targetX;

  return (
    <figure className="mt-4 rounded-lg border border-line bg-surface p-4" data-capstone="outcome-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label={`${candidates.map((c) => c.label).join(" and ")}. Each histogram is ${series[0]?.length ?? 0} simulated weeks of profit. Vertical line at ${dollars(atLeast)}.`}
      >
        {candidates.map((candidate, index) => {
          const top = plotTop(index);
          const recommended = candidate.id === action;
          const slot = plotW / BINS;
          return (
            <g key={candidate.id}>
              <text
                x={margin.l}
                y={top - 8}
                fill={recommended ? "var(--accent)" : "var(--ink)"}
                fontSize="14"
                fontWeight="600"
              >
                {candidate.label}
                {recommended ? " · recommended" : ""}
              </text>
              <text x={margin.l - 8} y={top + 11} textAnchor="end" fill="var(--muted)" fontSize="11">
                {maxCount.toLocaleString("en-US")}
              </text>
              <text
                x={margin.l - 8}
                y={top + panelH}
                textAnchor="end"
                fill="var(--muted)"
                fontSize="11"
              >
                0
              </text>
              <line
                x1={margin.l}
                x2={margin.l + plotW}
                y1={top + panelH}
                y2={top + panelH}
                stroke="var(--line)"
              />
              {counts[index].map((count, bin) => {
                const h = (count / maxCount) * panelH;
                if (h <= 0) return null;
                return (
                  <rect
                    key={bin}
                    x={margin.l + bin * slot + 0.5}
                    y={top + panelH - h}
                    width={Math.max(slot - 1, 0.4)}
                    height={h}
                    fill={recommended ? "var(--accent)" : "var(--ink)"}
                    opacity={recommended ? 0.9 : 0.35}
                  />
                );
              })}
            </g>
          );
        })}

        <line
          x1={lineX}
          x2={lineX}
          y1={plotTop(0)}
          y2={plotTop(candidates.length - 1) + panelH}
          stroke="var(--ink)"
          strokeDasharray="4 3"
          strokeWidth="1.5"
        />
        <rect
          x={targetAnchor === "end" ? targetTextX - 116 : targetTextX - 4}
          y={plotTop(0) + panelH + 12}
          width={120}
          height={18}
          fill="var(--surface)"
        />
        <text
          x={targetTextX}
          y={plotTop(0) + panelH + 25}
          textAnchor={targetAnchor}
          fill="var(--ink)"
          fontSize="12"
          fontWeight="600"
        >
          {targetLabel}
        </text>
        {axisTicks(lo, hi).map((tick) => (
          <text
            key={tick}
            x={xOf(tick)}
            y={height - 8}
            textAnchor="middle"
            fill="var(--muted)"
            fontSize="11"
          >
            {dollars(tick)}
          </text>
        ))}
      </svg>
    </figure>
  );
}

function HistoryDots({ history }: { history: { [key: string]: number | string }[] }) {
  const rows = history.map((row, index) => ({
    index,
    day: Number(row.day),
    demand: Number(row.demand),
  }));
  const plotted = rows.filter((row) => Number.isFinite(row.day) && Number.isFinite(row.demand));
  const days = plotted.map((row) => row.day);
  const demands = plotted.map((row) => row.demand);
  const minDay = Math.min(...days);
  const maxDay = Math.max(...days);
  const maxDemand = Math.max(0, ...demands);
  const yStep = maxDemand <= 40 ? 10 : 20;
  const yHi = Math.max(yStep, Math.ceil((maxDemand + yStep * 0.35) / yStep) * yStep);

  const width = 680;
  const height = 340;
  const margin = { l: 72, r: 28, t: 20, b: 52 };
  const plotW = width - margin.l - margin.r;
  const plotH = height - margin.t - margin.b;
  const xPad = 18;
  const xOf = (day: number) => {
    if (maxDay === minDay) return margin.l + plotW / 2;
    return margin.l + xPad + ((day - minDay) / (maxDay - minDay)) * (plotW - xPad * 2);
  };
  const yOf = (demand: number) => margin.t + (1 - demand / yHi) * plotH;
  const yTicks: number[] = [];
  for (let value = 0; value <= yHi + yStep * 0.001; value += yStep) yTicks.push(value);
  const dayTicks = [...new Set(days)].sort((a, b) => a - b);

  const seen = new Map<string, number>();
  const dots = plotted.map((row) => {
    const key = `${row.day}:${row.demand}`;
    const copy = seen.get(key) ?? 0;
    seen.set(key, copy + 1);
    return { ...row, x: xOf(row.day) + copy * 16, y: yOf(row.demand) };
  });

  return (
    <figure
      className="mt-4 rounded-lg border border-line bg-surface p-4"
      data-capstone="all-data-chart"
      data-points={history.length}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label={`Each dot is one past day. The height is how many loaves customers wanted that day. ${history.length} days are shown.`}
      >
        <text
          x={16}
          y={margin.t + plotH / 2}
          transform={`rotate(-90 16 ${margin.t + plotH / 2})`}
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="12"
        >
          Loaves customers wanted
        </text>
        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={margin.l}
              x2={margin.l + plotW}
              y1={yOf(tick)}
              y2={yOf(tick)}
              stroke="var(--line)"
            />
            <text x={margin.l - 8} y={yOf(tick) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">
              {tick.toLocaleString("en-US")}
            </text>
          </g>
        ))}
        <text
          x={margin.l + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="12"
        >
          Past day
        </text>
        {dayTicks.map((day) => (
          <text key={day} x={xOf(day)} y={height - 30} textAnchor="middle" fill="var(--ink)" fontSize="12">
            {`Day ${day}`}
          </text>
        ))}
        {dots.map((dot) => (
          <g key={dot.index}>
            <circle cx={dot.x} cy={dot.y} r="6" fill="var(--accent)" />
            <text x={dot.x} y={dot.y - 12} textAnchor="middle" fill="var(--ink)" fontSize="12" fontWeight="600">
              {dot.demand.toLocaleString("en-US")}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

function shortNodeName(node: DagNode): string {
  if (node.repeat === "once") return "Average demand";
  if (node.repeat === "daily") return "One day's demand";
  if (node.repeat === "weekly") return "One week's demand";
  const qty = node.option?.startsWith("qty-") ? node.option.slice("qty-".length) : "";
  return qty ? `Profit, ${qty} a day` : "Week's profit";
}

function RecipeDiagram({ nodes, edges }: { nodes: DagNode[]; edges: [string, string][] }) {
  const once = nodes.filter((node) => node.repeat === "once");
  const middle = nodes.filter((node) => node.repeat === "daily" || node.repeat === "weekly");
  const results = nodes.filter((node) => node.repeat === "result");
  const placed = new Set([...once, ...middle, ...results].map((node) => node.id));
  const rows = [once, middle, [...results, ...nodes.filter((node) => !placed.has(node.id))]].filter(
    (row) => row.length > 0
  );

  const boxW = 156;
  const boxH = 70;
  const gapX = 24;
  const gapY = 62;
  const padX = 16;
  const padY = 12;
  const width = Math.max(
    360,
    ...rows.map((row) => padX * 2 + row.length * boxW + Math.max(0, row.length - 1) * gapX)
  );
  const height = padY * 2 + rows.length * boxH + (rows.length - 1) * gapY;

  const boxes = rows.flatMap((row, rowIndex) => {
    const rowWidth = row.length * boxW + Math.max(0, row.length - 1) * gapX;
    const x0 = (width - rowWidth) / 2;
    const y = padY + rowIndex * (boxH + gapY);
    return row.map((node, index) => ({
      node,
      x: x0 + index * (boxW + gapX),
      y,
    }));
  });
  const byId = new Map(boxes.map((box) => [box.node.id, box]));
  let number = 0;
  const numbered = boxes.map((box) => {
    number += 1;
    return { ...box, n: number, name: shortNodeName(box.node) };
  });

  return (
    <figure
      className="mt-4 rounded-lg border border-line bg-surface p-4"
      data-capstone="dag"
      data-nodes={nodes.length}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        className="block h-auto w-full"
        role="img"
        aria-label="Average demand leads to one day's demand, which leads to both choices for the week's profit."
      >
        <defs>
          <marker
            id="capstone-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink)" />
          </marker>
        </defs>
        {numbered.map((box) => (
          <g key={box.node.id}>
            <rect
              x={box.x}
              y={box.y}
              width={boxW}
              height={boxH}
              rx="8"
              fill="var(--paper)"
              stroke="var(--line)"
              strokeWidth="1.5"
            />
            <text
              x={box.x + boxW / 2}
              y={box.y + 28}
              textAnchor="middle"
              fill="var(--accent)"
              fontSize="14"
              fontWeight="700"
            >
              {box.n}
            </text>
            <text
              x={box.x + boxW / 2}
              y={box.y + 50}
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="14"
              fontWeight="600"
            >
              {box.name}
            </text>
          </g>
        ))}
        {edges.map(([from, to]) => {
          const source = byId.get(from);
          const target = byId.get(to);
          if (!source || !target) return null;
          return (
            <line
              key={`${from}-${to}`}
              x1={source.x + boxW / 2}
              y1={source.y + boxH}
              x2={target.x + boxW / 2}
              y2={target.y - 2}
              stroke="var(--ink)"
              strokeWidth="1.5"
              markerEnd="url(#capstone-arrow)"
            />
          );
        })}
      </svg>
      <ol className="mt-4 list-decimal space-y-2 pl-5">
        {numbered.map((box) => (
          <li key={box.node.id}>{box.node.plain}</li>
        ))}
      </ol>
    </figure>
  );
}
