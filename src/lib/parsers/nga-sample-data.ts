// ============================================
// NGA/NOAA Chart Corrections - Built-in Sample Data
// ============================================
// Realistic sample data based on actual NGA weekly chart correction format.
// Used as fallback for demo/display when no PDF URL is available.

export interface NGAChartCorrection {
  chartNumber: string;
  edition: string;
  lastNM: string;
  corrections: NGAChartItem[];
}

export interface NGAChartItem {
  type: 'delete' | 'add' | 'change' | 'insert';
  description: string;
  latitude: number | null;
  longitude: number | null;
}

/**
 * Built-in sample corrections mimicking real NGA Weekly Chart Corrections format.
 * These are based on the typical format found in NGA UNTM publications.
 */
export const NGA_SAMPLE_CORRECTIONS: NGAChartCorrection[] = [
  {
    chartNumber: '97460',
    edition: '7',
    lastNM: '32/25',
    corrections: [
      {
        type: 'delete',
        description: 'Black dot "TV TR 211"',
        latitude: 26.21,
        longitude: 127.7217,
      },
      {
        type: 'delete',
        description: 'Light',
        latitude: 26.6417,
        longitude: 127.8783,
      },
      {
        type: 'change',
        description: 'Range of light to 3M',
        latitude: 26.6417,
        longitude: 127.8783,
      },
    ],
  },
  {
    chartNumber: '92340',
    edition: '12',
    lastNM: '24/25',
    corrections: [
      {
        type: 'insert',
        description: 'Buoy, unlit, can-shaped, yellow, "YC"',
        latitude: 24.4667,
        longitude: 54.0333,
      },
      {
        type: 'delete',
        description: 'Buoy, lit, cone-shaped, red, "RB 2"',
        latitude: 24.4667,
        longitude: 54.0333,
      },
    ],
  },
  {
    chartNumber: '53360',
    edition: '45',
    lastNM: '33/25',
    corrections: [
      {
        type: 'change',
        description: 'Depth contour, 10m, to 12m',
        latitude: 33.5833,
        longitude: 130.4167,
      },
      {
        type: 'add',
        description: 'Wreck, dangerous, depth 22m',
        latitude: 33.5833,
        longitude: 130.4167,
      },
      {
        type: 'add',
        description: 'Sounding 4.2',
        latitude: 33.6,
        longitude: 130.4333,
      },
    ],
  },
  {
    chartNumber: '81430',
    edition: '28',
    lastNM: '25/25',
    corrections: [
      {
        type: 'change',
        description: 'Light characteristic from Fl(3)12s to Fl(2)6s',
        latitude: 1.2667,
        longitude: 103.75,
      },
      {
        type: 'delete',
        description: 'Shoal, depth 2.1m',
        latitude: 1.2833,
        longitude: 103.7333,
      },
      {
        type: 'add',
        description: 'Light, Fl(2)6s 12M, on pile',
        latitude: 1.2667,
        longitude: 103.75,
      },
    ],
  },
  {
    chartNumber: '26180',
    edition: '56',
    lastNM: '30/25',
    corrections: [
      {
        type: 'change',
        description: 'Buoy, lit, pillar, red, "RB 14" - amend characteristic to Q(1)+LFl 15s',
        latitude: 52.0833,
        longitude: 1.25,
      },
      {
        type: 'delete',
        description: 'Foul area, rocks',
        latitude: 52.0833,
        longitude: 1.2667,
      },
    ],
  },
  {
    chartNumber: '73070',
    edition: '33',
    lastNM: '26/25',
    corrections: [
      {
        type: 'insert',
        description: 'Buoy, lit, spar, green, "GB 8"',
        latitude: 35.5,
        longitude: 139.6667,
      },
      {
        type: 'change',
        description: 'Channel, amend limits',
        latitude: 35.5,
        longitude: 139.6667,
      },
      {
        type: 'add',
        description: 'Sounding 8.3',
        latitude: 35.5167,
        longitude: 139.6833,
      },
    ],
  },
];

/**
 * Metadata about the NGA sample data for UI display.
 */
export const NGA_SAMPLE_METADATA = {
  publication: 'NGA Weekly Chart Corrections',
  weekNumber: 33,
  year: 2025,
  publicationDate: '2025-08-14',
  totalCharts: NGA_SAMPLE_CORRECTIONS.length,
  totalCorrections: NGA_SAMPLE_CORRECTIONS.reduce(
    (sum, chart) => sum + chart.corrections.length,
    0,
  ),
};
