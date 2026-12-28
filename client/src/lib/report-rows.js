export function categoryRows(items) {
  return items.map((item) => ({
    key: `${item.category_name}-${item.currency}`,
    name: item.category_name,
    label: `${item.category_name} (${item.currency})`,
    currency: item.currency,
    value: Number(item.total),
    percentage: Number(item.percentage),
  }))
}
