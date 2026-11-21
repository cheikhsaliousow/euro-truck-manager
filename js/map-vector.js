/* ============================================================
   Carte vectorielle hors ligne (PMTiles).
   Style OSM-like : fond clair, eau bleue, routes hiérarchisées
   et libellés de villes. Rendu local, sans serveur de tuiles.
   ============================================================ */

function ramp(stops) {
  return z => {
    if (z <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i += 1) {
      const [z1, w1] = stops[i];
      if (z <= z1) {
        const [z0, w0] = stops[i - 1];
        const t = (z - z0) / Math.max(0.001, z1 - z0);
        return w0 + (w1 - w0) * t;
      }
    }
    return stops[stops.length - 1][1];
  };
}

const COLORS = {
  land: '#f2efe9',
  water: '#aad3df',
  nature: '#cdebb0',
  urban: '#e8e6e1',
  boundary: '#c4b5d4',
  motorway: '#e892a2',
  motorwayCase: '#c1546a',
  trunk: '#f9b29c',
  trunkCase: '#d98a6a',
  primary: '#fcd6a4',
  primaryCase: '#d9b36a',
  secondary: '#f7fabf',
  secondaryCase: '#d9d27a',
  local: '#ffffff',
  localCase: '#d9d6cf',
  cityLabel: '#333333',
  regionLabel: '#6b7280',
  countryLabel: '#6b7280',
  labelHalo: '#ffffff'
};

const WIDTHS = {
  motorwayCase: ramp([[3, 1.2], [4, 1.7], [5, 2.6], [6, 4.0], [7, 5.2]]),
  motorway: ramp([[3, 0.8], [4, 1.1], [5, 1.8], [6, 2.9], [7, 3.9]]),
  trunkCase: ramp([[4, 1.0], [5, 1.5], [6, 2.7], [7, 4.0]]),
  trunk: ramp([[4, 0.7], [5, 1.0], [6, 1.9], [7, 3.0]]),
  primaryCase: ramp([[4, 0.9], [5, 1.3], [6, 2.3], [7, 3.4]]),
  primary: ramp([[4, 0.6], [5, 0.9], [6, 1.6], [7, 2.5]]),
  secondaryCase: ramp([[5, 0.9], [6, 1.7], [7, 2.5]]),
  secondary: ramp([[5, 0.6], [6, 1.1], [7, 1.8]]),
  localCase: ramp([[6, 1.1], [7, 1.9]]),
  local: ramp([[6, 0.7], [7, 1.3]]),
  path: ramp([[7, 1.0]])
};

export function createVectorMapLayer(url, bounds) {
  const l = window.protomapsL;
  if (!l) return null;

  const roadLine = (color, width) => new l.LineSymbolizer({
    color, width, lineCap: 'round', lineJoin: 'round'
  });

  const kind = feature => (feature && feature.props ? feature.props.kind : undefined);
  const detail = feature => (feature && feature.props ? feature.props.kind_detail : undefined);
  const labelName = feature => (feature && feature.props
    ? (feature.props['name:fr'] || feature.props.name || '')
    : '');
  const excludedLabel = feature => ['Corse', 'Corsica', 'Malte', 'Malta', 'Chypre', 'Cyprus', 'Crète', 'Crete']
    .includes(labelName(feature));

  const paintRules = [
    { dataLayer: 'earth', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.land }) },
    { dataLayer: 'water', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.water }) },
    { dataLayer: 'landcover', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.nature }) },
    { dataLayer: 'landuse', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.urban }) },
    {
      dataLayer: 'boundaries',
      symbolizer: new l.LineSymbolizer({
        color: COLORS.boundary, width: 0.8, opacity: 0.8, dash: [2.4, 2.2]
      })
    },

    {
      dataLayer: 'roads', minzoom: 6,
      filter: (z, f) => ['minor_road', 'other'].includes(kind(f)),
      symbolizer: roadLine(COLORS.localCase, WIDTHS.localCase)
    },
    {
      dataLayer: 'roads', minzoom: 6,
      filter: (z, f) => ['minor_road', 'other'].includes(kind(f)),
      symbolizer: roadLine(COLORS.local, WIDTHS.local)
    },
    {
      dataLayer: 'roads', minzoom: 7,
      filter: (z, f) => kind(f) === 'path',
      symbolizer: roadLine(COLORS.local, WIDTHS.path)
    },

    {
      dataLayer: 'roads', minzoom: 5,
      filter: (z, f) => kind(f) === 'medium_road',
      symbolizer: roadLine(COLORS.secondaryCase, WIDTHS.secondaryCase)
    },
    {
      dataLayer: 'roads', minzoom: 5,
      filter: (z, f) => kind(f) === 'medium_road',
      symbolizer: roadLine(COLORS.secondary, WIDTHS.secondary)
    },

    {
      dataLayer: 'roads', minzoom: 4,
      filter: (z, f) => kind(f) === 'major_road' && ['primary', 'primary_link'].includes(detail(f)),
      symbolizer: roadLine(COLORS.primaryCase, WIDTHS.primaryCase)
    },
    {
      dataLayer: 'roads', minzoom: 4,
      filter: (z, f) => kind(f) === 'major_road' && ['primary', 'primary_link'].includes(detail(f)),
      symbolizer: roadLine(COLORS.primary, WIDTHS.primary)
    },
    {
      dataLayer: 'roads', minzoom: 4,
      filter: (z, f) => kind(f) === 'major_road' && ['trunk', 'trunk_link'].includes(detail(f)),
      symbolizer: roadLine(COLORS.trunkCase, WIDTHS.trunkCase)
    },
    {
      dataLayer: 'roads', minzoom: 4,
      filter: (z, f) => kind(f) === 'major_road' && ['trunk', 'trunk_link'].includes(detail(f)),
      symbolizer: roadLine(COLORS.trunk, WIDTHS.trunk)
    },
    {
      dataLayer: 'roads', minzoom: 3,
      filter: (z, f) => kind(f) === 'highway',
      symbolizer: roadLine(COLORS.motorwayCase, WIDTHS.motorwayCase)
    },
    {
      dataLayer: 'roads', minzoom: 3,
      filter: (z, f) => kind(f) === 'highway',
      symbolizer: roadLine(COLORS.motorway, WIDTHS.motorway)
    }
  ];

  const labelRules = [
    {
      dataLayer: 'places',
      filter: (z, f) => kind(f) === 'country' && !excludedLabel(f),
      symbolizer: new l.CenteredTextSymbolizer({
        labelProps: ['name:fr', 'name'],
        fill: COLORS.countryLabel,
        stroke: COLORS.labelHalo,
        width: 2,
        font: '600 12px sans-serif',
        lineHeight: 1.2,
        textTransform: 'uppercase'
      }),
      maxzoom: 5
    },
    {
      dataLayer: 'places',
      filter: (z, f) => kind(f) === 'region' && !excludedLabel(f),
      symbolizer: new l.CenteredTextSymbolizer({
        labelProps: ['name:fr', 'name'],
        fill: COLORS.regionLabel,
        stroke: COLORS.labelHalo,
        width: 2,
        font: '500 10px sans-serif',
        lineHeight: 1.2,
        textTransform: 'uppercase'
      }),
      minzoom: 4
    },
    {
      dataLayer: 'places',
      filter: (z, f) => {
        if (kind(f) !== 'locality' || z < 5) return false;
        const mz = Number(f.props.min_zoom) || 9;
        return mz <= (z >= 7 ? 6 : 5);
      },
      symbolizer: new l.OffsetTextSymbolizer({
        labelProps: ['name:fr', 'name'],
        fill: COLORS.cityLabel,
        stroke: COLORS.labelHalo,
        width: 2.4,
        offsetX: 8,
        offsetY: 4.5,
        lineHeight: 1.15,
        font: (z, f) => {
          const minZoom = Number(f && f.props ? f.props.min_zoom : 9) || 9;
          if (minZoom <= 4) return '700 12px sans-serif';
          if (minZoom <= 5) return '600 11px sans-serif';
          return '500 10px sans-serif';
        }
      }),
      minzoom: 5,
      sort: (a, b) => {
        const av = Number(a && a.props ? a.props.min_zoom : 9) || 9;
        const bv = Number(b && b.props ? b.props.min_zoom : 9) || 9;
        return av - bv;
      }
    }
  ];

  return l.leafletLayer({
    url,
    sources: { '': { url, maxDataZoom: 7, levelDiff: 0 } },
    paintRules,
    labelRules,
    maxDataZoom: 7,
    keepBuffer: 10,
    bounds: L.latLngBounds(bounds),
    noWrap: true,
    backgroundColor: COLORS.land,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · <a href="https://protomaps.com" target="_blank" rel="noopener noreferrer">Protomaps</a>'
  });
}

export function createVectorBackgroundLayer(url) {
  const l = window.protomapsL;
  if (!l) return null;

  const roadLine = (color, width) => new l.LineSymbolizer({
    color, width, lineCap: 'round', lineJoin: 'round'
  });

  const kind = feature => (feature && feature.props ? feature.props.kind : undefined);
  const labelName = feature => (feature && feature.props
    ? (feature.props['name:fr'] || feature.props.name || '')
    : '');
  const excludedLabel = feature => ['Corse', 'Corsica', 'Malte', 'Malta', 'Chypre', 'Cyprus', 'Crète', 'Crete']
    .includes(labelName(feature));

  const paintRules = [
    { dataLayer: 'earth', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.land }) },
    { dataLayer: 'water', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.water }) },
    { dataLayer: 'landcover', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.nature }) },
    { dataLayer: 'landuse', symbolizer: new l.PolygonSymbolizer({ fill: COLORS.urban }) },
    {
      dataLayer: 'boundaries',
      symbolizer: new l.LineSymbolizer({ color: COLORS.boundary, width: 0.8, opacity: 0.8 })
    },
    {
      dataLayer: 'roads',
      filter: (z, f) => kind(f) === 'major_road',
      symbolizer: roadLine(COLORS.primaryCase, 1.5)
    },
    {
      dataLayer: 'roads',
      filter: (z, f) => kind(f) === 'major_road',
      symbolizer: roadLine(COLORS.primary, 1.0)
    },
    {
      dataLayer: 'roads',
      filter: (z, f) => kind(f) === 'highway',
      symbolizer: roadLine(COLORS.motorwayCase, 1.9)
    },
    {
      dataLayer: 'roads',
      filter: (z, f) => kind(f) === 'highway',
      symbolizer: roadLine(COLORS.motorway, 1.3)
    }
  ];

  const labelRules = [
    {
      dataLayer: 'places',
      filter: (z, f) => kind(f) === 'country' && !excludedLabel(f),
      symbolizer: new l.CenteredTextSymbolizer({
        labelProps: ['name:fr', 'name'],
        fill: COLORS.countryLabel,
        stroke: COLORS.labelHalo,
        width: 2,
        font: '600 12px sans-serif',
        textTransform: 'uppercase'
      })
    },
    {
      dataLayer: 'places',
      filter: (z, f) => kind(f) === 'region' && !excludedLabel(f),
      symbolizer: new l.CenteredTextSymbolizer({
        labelProps: ['name:fr', 'name'],
        fill: COLORS.regionLabel,
        stroke: COLORS.labelHalo,
        width: 2,
        font: '500 10px sans-serif',
        textTransform: 'uppercase'
      })
    }
  ];

  return l.leafletLayer({
    url,
    sources: { '': { url, maxDataZoom: 3, levelDiff: 0 } },
    paintRules,
    labelRules,
    maxDataZoom: 3,
    keepBuffer: 12,
    noWrap: true,
    backgroundColor: COLORS.land,
    attribution: ''
  });
}
