// Shared chart palette and tooltip styling so every chart matches the
// premium fintech light theme. Rose, lavender, muted teal and muted gold
// are used for category breakdowns. Green (success) and red-rose (danger)
// are reserved for income/expense series.
export const CHART_COLORS = [
  '#A85A7A', // dusty rose
  '#7B6BA8', // lavender
  '#3A7A6A', // muted teal
  '#C9A227', // muted gold
  '#B84A6A', // deep rose
  '#6A5A98', // deep lavender
]

export const CHART_TOOLTIP_STYLE = {
  background: '#FFFFFF',
  border: '1px solid #E5D0DA',
  borderRadius: 8,
  color: '#2D1F2D',
  boxShadow: '0 4px 16px rgba(45, 31, 45, 0.08)',
}

export const CHART_TOOLTIP_LABEL_STYLE = {
  color: '#2D1F2D',
  fontWeight: 600,
}

export const CHART_AXIS_TICK = { fill: '#6B5A6B', fontSize: 11 }

export const CHART_GRID_STROKE = '#E5D0DA'