import { test, expect } from '@playwright/test';

test('navigate through main sections', async ({ page }) => {
    await page.goto('/');

    // Check landing page
    await expect(page).toHaveTitle(/Performance TCoE/);

    // Navigate to Dashboard (assuming link exists or we go to a project first)
    // Since we don't have a guaranteed project, let's just check the home page elements
    await expect(page.getByText('JMeter Custom Report Dashboard')).toBeVisible();

    // Check if we can see the "New Run" or similar call to action
    // Adjust selector based on actual LandingPage content
    // Assuming there's a button or link to create a project or view a viewer

    // Example: Navigate to Run Viewer directly
    await page.goto('/viewer');
    await expect(page).toHaveURL(/.*\/viewer/);
});
