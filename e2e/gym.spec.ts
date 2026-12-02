import { expect, test, type Page } from '@playwright/test';

// Set SHOTS=<dir> to save a screenshot of each screen for a visual review.
const shotsDir = process.env.SHOTS;
async function shot(page: Page, name: string) {
  if (shotsDir) await page.screenshot({ path: `${shotsDir}/${name}.png`, fullPage: true });
}

async function createExercise(page: Page, name: string, group: string) {
  await page.getByRole('link', { name: 'Add exercise' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('textbox', { name: 'Muscle group' }).fill(group);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
}

test('GymWork: set up, train in any order, finish and see the chart', async ({ page }) => {
  await page.goto('/');
  await shot(page, '01-tasks');
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'GymWork' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'GymWork' })).toBeVisible();
  await shot(page, '02-hub-empty');

  // Exercises
  await page.getByRole('link', { name: /Exercises/ }).click();
  await createExercise(page, 'Overhead press', 'Shoulders');
  await createExercise(page, 'Seated row', 'Back');
  await shot(page, '03-exercises');
  await page.getByRole('button', { name: 'Back' }).click();

  // Workout A with both exercises
  await page.getByRole('link', { name: /Workouts/ }).click();
  await page.getByRole('button', { name: 'Create Workout A' }).click();
  for (const name of ['Overhead press', 'Seated row']) {
    await page.getByRole('button', { name: 'Add exercise' }).click();
    await page.getByRole('dialog', { name: 'Add exercise' }).getByRole('button', { name }).click();
  }
  await expect(page.getByRole('button', { name: /Reorder Seated row/ })).toBeVisible();
  await shot(page, '04-workouts');
  await page.getByRole('button', { name: 'Done' }).click();

  // Train: the second exercise first
  await shot(page, '05-hub');
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await page.getByRole('button', { name: /All exercises/ }).click();
  await page
    .getByRole('dialog', { name: 'All exercises' })
    .getByRole('button', { name: /Seated row/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Seated row' })).toBeVisible();
  const weight = page.getByRole('textbox', { name: 'Weight (kg) in kilograms' });
  await weight.fill('40');
  await weight.press('Enter');
  await page.getByRole('button', { name: 'Log set 1' }).click();
  await page.getByRole('button', { name: 'Log set 2' }).click();
  await expect(page.getByRole('region', { name: 'Rest timer' })).toContainText(
    'Resting · Seated row',
  );
  await shot(page, '06-focus');

  await page.getByRole('button', { name: /All exercises/ }).click();
  await shot(page, '07-picker');
  await page
    .getByRole('dialog', { name: 'All exercises' })
    .getByRole('button', { name: /Overhead press/ })
    .click();
  await page.getByRole('button', { name: 'Increase weight (kg)' }).click();
  await page.getByRole('button', { name: 'Log set 1' }).click();
  await page.getByRole('button', { name: 'Suggest' }).click();
  await expect(page.getByText('Rule-based suggestion', { exact: true })).toBeVisible();
  await shot(page, '08-suggest');
  await page.getByRole('button', { name: 'Finish' }).click();

  // Evolution shows the logged load
  await expect(page.getByText(/Workout A finished: 2 exercises, 3 sets/)).toBeVisible();
  await page.getByRole('link', { name: /Evolution/ }).click();
  const row = page.getByRole('link', { name: /Seated row/ });
  await expect(row).toContainText('40 kg');
  await shot(page, '09-evolution');
  await row.click();
  await expect(
    page.getByRole('img', { name: /Line chart of top weight per session/ }),
  ).toBeVisible();
  await expect(page.getByRole('definition').filter({ hasText: '40 kg' }).first()).toBeVisible();
  await shot(page, '10-evolution-detail');
});
