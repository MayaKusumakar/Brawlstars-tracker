import {
  Chart as ChartJS, Filler, Legend, LineController, LineElement, LinearScale, PointElement,
  RadarController, RadialLinearScale, Tooltip,
} from 'chart.js';
import { THEME } from '../lib/theme';

ChartJS.register(LineController, RadarController, LineElement, PointElement, LinearScale, RadialLinearScale, Filler, Tooltip, Legend);

ChartJS.defaults.color = THEME.mut;
ChartJS.defaults.borderColor = THEME.grid;
ChartJS.defaults.font.family = 'Inter, system-ui, sans-serif';
ChartJS.defaults.font.size = 12;
ChartJS.defaults.plugins.tooltip.backgroundColor = '#141921';
ChartJS.defaults.plugins.tooltip.borderColor = THEME.line2;
ChartJS.defaults.plugins.tooltip.borderWidth = 1;
ChartJS.defaults.plugins.tooltip.padding = 10;
