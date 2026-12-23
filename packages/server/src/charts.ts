// Saving and removing charts. Both run through the one queue.
import { randomUUID } from "node:crypto";
import type { SaveChartInput } from "@finapp/shared/agent-inputs";
import { CATEGORIES } from "@finapp/shared/categories";
import { chartData, MAX_CHARTS } from "@finapp/shared/charts";
import { cleanMerchant } from "@finapp/shared/labels";
import type { ChartSpec } from "@finapp/shared/schemas";
import { ChangeError, NO_CATEGORY, NO_MATCH } from "./labeling.ts";
import { readDataSet } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { CATEGORIES_FILE, deleteChart, listChartIds, listCharts, readDataFile, writeChart } from "./storage.ts";

const NO_CHART = "That chart no longer exists.";
const TOO_MANY_CHARTS = `There are already ${MAX_CHARTS} charts, which is the most allowed. Remove one first.`;

// FACTORY:BEGIN same-chart-spec
/**
 * Whether two specs are identical: the same title, type, groupBy, months, category and
 * merchant (a missing one equals an undefined one), and the same `show` values in the same
 * order.
 */
export function sameChartSpec(a: ChartSpec, b: ChartSpec): boolean {
  function arraysEqual(x: unknown[], y: unknown[]): boolean {
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) {
      if (x[i] !== y[i]) return false;
    }
    return true;
  }

  return (
    a.title === b.title &&
    a.type === b.type &&
    a.groupBy === b.groupBy &&
    a.months === b.months &&
    a.category === b.category &&
    a.merchant === b.merchant &&
    arraysEqual(a.show, b.show)
  );
}
// FACTORY:END same-chart-spec

// FACTORY:BEGIN save-chart
/**
 * Creates or replaces a chart, all inside enqueue. The input is already validated. The stored
 * spec is the input without chartId. Checks, in this order, each throwing ChangeError 400 and
 * writing nothing:
 * 1. input.chartId given and not in listChartIds(dir): NO_CHART;
 * 2. input.category given and neither in CATEGORIES nor in the stored CATEGORIES_FILE:
 *    NO_CATEGORY;
 * 3. input.merchant given and no transaction (of readDataSet(dir)) has
 *    cleanMerchant(merchant) === input.merchant: NO_MATCH.
 * With a chartId, that chart is replaced (writeChart), even if its file is damaged. Without
 * one: if a chart of listCharts(dir) is sameChartSpec as the new spec, its id is used and
 * nothing is written; else if listChartIds(dir) already has MAX_CHARTS or more:
 * TOO_MANY_CHARTS (400); else it is written under randomUUID(). Resolves to that id and
 * hasData: whether any cents value in chartData(data, spec).points is not 0.
 */
export function saveChart(dir: string, input: SaveChartInput): Promise<{ chartId: string; hasData: boolean }> {
  return enqueue(async () => {
    const { chartId, ...spec } = input;

    // Check 1: chartId validation
    if (chartId !== undefined && !(await listChartIds(dir)).includes(chartId)) {
      throw new ChangeError(400, NO_CHART);
    }

    // Check 2: category validation
    if (spec.category !== undefined) {
      const customCategories = await readDataFile(dir, CATEGORIES_FILE);
      const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
      if (!allCategories.includes(spec.category)) {
        throw new ChangeError(400, NO_CATEGORY);
      }
    }

    // Check 3: merchant validation
    if (spec.merchant !== undefined) {
      const data = await readDataSet(dir);
      const matches = data.transactions.some(t => cleanMerchant(t.merchant) === spec.merchant);
      if (!matches) {
        throw new ChangeError(400, NO_MATCH);
      }
    }

    if (chartId !== undefined) {
      // Replace existing chart
      await writeChart(dir, chartId, spec);
      const chartDataResult = chartData(await readDataSet(dir), spec);
      const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
      return { chartId, hasData };
    }

    // Without chartId: check for existing chart with same spec
    const existingCharts = await listCharts(dir);
    const existingChart = existingCharts.find(c => sameChartSpec(c.spec, spec));
    if (existingChart) {
      const chartDataResult = chartData(await readDataSet(dir), spec);
      const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
      return { chartId: existingChart.id, hasData };
    }

    // Check MAX_CHARTS limit
    if ((await listChartIds(dir)).length >= MAX_CHARTS) {
      throw new ChangeError(400, TOO_MANY_CHARTS);
    }

    // Create new chart
    const newId = randomUUID();
    await writeChart(dir, newId, spec);
    const chartDataResult = chartData(await readDataSet(dir), spec);
    const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
    return { chartId: newId, hasData };
  });
}
// FACTORY:END save-chart

// FACTORY:BEGIN remove-chart
/**
 * Deletes a chart, inside enqueue. A chartId that is not in listChartIds(dir) (whatever its
 * form, such as "../rules") throws ChangeError 400 NO_CHART and touches nothing.
 */
export function removeChart(dir: string, chartId: string): Promise<void> {
  return enqueue(async () => {
    if (!(await listChartIds(dir)).includes(chartId)) {
      throw new ChangeError(400, NO_CHART);
    }
    await deleteChart(dir, chartId);
  });
}
// FACTORY:END remove-chart
