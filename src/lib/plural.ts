const rules = new Intl.PluralRules('en');

/** "1 set", "3 sets": picks the form from the locale's plural rules. */
export function count(n: number, forms: { one: string; other: string }): string {
  const form = rules.select(n) === 'one' ? forms.one : forms.other;
  return `${new Intl.NumberFormat('en').format(n)} ${form}`;
}
