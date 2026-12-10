import { Radar } from 'react-chartjs-2';
import './setup';
import { THEME } from '../lib/theme';

/** One brawler's per-round stats against the average across every brawler in view (100 = average). */
export function RadarChart({ brawler, labels, values }: { brawler: string; labels: string[]; values: number[] }) {
  return (
    <Radar
      aria-label="Radar chart of one brawler's stats against your average"
      data={{
        labels,
        datasets: [
          {
            label: brawler, data: values,
            borderColor: THEME.acc, backgroundColor: 'rgba(110,231,249,.12)', borderWidth: 2,
            pointRadius: 4, pointBackgroundColor: THEME.acc, pointBorderColor: THEME.solid, pointBorderWidth: 2,
          },
          {
            label: 'Average', data: labels.map(() => 100),
            borderColor: THEME.mut, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, backgroundColor: 'transparent',
          },
        ],
      }}
      options={{
        responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
        scales: {
          r: {
            suggestedMin: 0, suggestedMax: 200,
            angleLines: { color: THEME.grid }, grid: { color: THEME.grid },
            pointLabels: { color: THEME.ink, font: { size: 13, weight: 500 } },
            ticks: { display: false },
          },
        },
        plugins: {
          legend: { labels: { boxWidth: 10, color: THEME.ink } },
          tooltip: { callbacks: { label: item => `${item.dataset.label}: ${item.raw} (100 = average)` } },
        },
      }}
    />
  );
}
