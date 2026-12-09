const { test, expect } = require('@playwright/test')

test.beforeEach(async ({ page, baseURL }) => {
  // Keep the tests independent of public endpoints, fonts and autocomplete APIs.
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort())
  await page.goto('/test/browser/fixture.html')
})

async function createYasgui(page) {
  await page.evaluate(() => {
    window.yasgui = new Yasgui(document.querySelector('#yasgui'), {
      persistenceId: 'upgrade-regression',
      populateFromUrl: false,
      requestConfig: { endpoint: location.origin + '/sparql', method: 'POST' },
      yasqe: { autocompleters: [] },
    })
  })
}

test('sanitization removes executable markup and preserves safe formatting and links', async ({ page }) => {
  await page.evaluate(() => {
    window.yasr = new Yasr(document.querySelector('#yasr'), { persistenceId: null })
    window.executed = false
  })
  for (const payload of [
    '<img src=x onerror="window.executed=true">',
    '<svg onload="window.executed=true"></svg>',
    '<a href="javascript:window.executed=true">unsafe link</a>',
  ]) {
    await page.evaluate(html => {
      document.querySelector('#sanitized').innerHTML = yasr.utils.sanitize(html)
    }, payload)
    await expect(page.locator('#sanitized [onerror], #sanitized [onload], #sanitized [href^="javascript:"]')).toHaveCount(0)
  }
  await page.evaluate(() => {
    document.querySelector('#sanitized').innerHTML = yasr.utils.sanitize(
      '<strong>Formatted label</strong><a href="https://example.org/resource">Resource</a>'
    )
  })
  await expect(page.locator('#sanitized strong')).toHaveText('Formatted label')
  const link = page.locator('#sanitized a')
  await expect(link).toHaveAttribute('href', 'https://example.org/resource')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(await page.evaluate(() => window.executed)).toBe(false)
})

test('query results render hostile literals as text and retain working IRI links', async ({ page }) => {
  const literal = '<img src=x onerror="window.executed=true"> & "quoted"'
  let submittedQuery
  await page.route('**/sparql', async route => {
    submittedQuery = new URLSearchParams(route.request().postData()).get('query')
    await route.fulfill({
      contentType: 'application/sparql-results+json',
      json: {
        head: { vars: ['label', 'resource'] },
        results: { bindings: [{
          label: { type: 'literal', value: literal },
          resource: { type: 'uri', value: 'https://example.org/resource' },
        }] },
      },
    })
  })
  await createYasgui(page)
  const query = 'SELECT ?label ?resource WHERE { ?resource ?p ?label }'
  await page.evaluate(async query => {
    const tab = yasgui.getTab()
    tab.setQuery(query)
    await tab.query()
  }, query)
  expect(submittedQuery).toBe(query)
  const table = page.locator('#yasgui table')
  await expect(table).toContainText(literal)
  await expect(table.locator('img')).toHaveCount(0)
  await expect(table.locator('a.iri')).toHaveAttribute('href', 'https://example.org/resource')
  expect(await page.evaluate(() => window.executed)).toBeUndefined()
})

test('query tabs retain their values and active selection after reload', async ({ page }) => {
  await createYasgui(page)
  await page.evaluate(() => {
    yasgui.getTab().setName('First')
    yasgui.getTab().setQuery('ASK { ?s ?p ?o }')
    const second = yasgui.addTab(true)
    second.setName('Second')
    second.setQuery('SELECT * WHERE { ?s ?p ?o } LIMIT 2')
  })
  await page.getByRole('tab', { name: 'First', exact: true }).click()
  await expect.poll(() => page.evaluate(() => yasgui.getTab().getQuery())).toBe('ASK { ?s ?p ?o }')
  await page.reload()
  await createYasgui(page)
  await expect(page.getByRole('tab', { name: 'First', exact: true })).toHaveAttribute('aria-selected', 'true')
  expect(await page.evaluate(() => yasgui.getTab().getQuery())).toBe('ASK { ?s ?p ?o }')
  await page.getByRole('tab', { name: 'Second', exact: true }).click()
  expect(await page.evaluate(() => yasgui.getTab().getQuery())).toBe('SELECT * WHERE { ?s ?p ?o } LIMIT 2')
})

test('endpoint history suggestions strip executable markup and keep search highlighting', async ({ page }) => {
  await createYasgui(page)
  await page.evaluate(() => yasgui.getTab().setEndpoint(location.origin + '/sparql', [
    'https://example.org/query<img src=x onerror="window.executed=true">',
  ]))
  await page.locator('#yasgui input.autocomplete').fill('example.org')
  const suggestions = page.locator('#yasgui .autocompleteList')
  await expect(suggestions).toContainText('https://example.org/query')
  await expect(suggestions.locator('b')).toHaveText('example.org')
  await expect(suggestions.locator('script, [onerror], [onload]')).toHaveCount(0)
  expect(await page.evaluate(() => window.executed)).toBeUndefined()
})

test('SPEX mounts and its settings panel responds to user interaction', async ({ page }) => {
  await page.evaluate(() => spex.render('#spex', {
    sparqlEndpoint: null, username: null, password: null, namedGraph: null,
    prefixes: [], forceIntrospection: false,
  }))
  const app = page.locator('#spex')
  await expect(app.getByRole('heading', { name: 'SPEX', exact: true })).toBeVisible()
  await expect(app.getByLabel('Sparql Endpoint URL')).toBeVisible()
  await app.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(app.getByLabel('Sparql Endpoint URL')).toHaveCount(0)
  await app.getByTitle('Options', { exact: true }).click()
  await expect(app.getByLabel('Sparql Endpoint URL')).toBeVisible()
})

test('the Vue graph lays out nodes and links and updates reactive data', async ({ page }) => {
  await page.evaluate(() => {
    window.graphState = Vue.reactive({ nodes: [{ id: 'a' }, { id: 'b' }] })
    Vue.createApp({
      render: () => Vue.h(VueGraphLayout.GraphLayout, {
        nodes: graphState.nodes,
        links: [{ source: 'a', target: 'b', label: 'relation' }],
        activeLinks: [],
      }, { node: ({ node }) => Vue.h('span', node.id) }),
    }).mount('#graph')
  })
  await expect(page.locator('#graph .node')).toHaveCount(2)
  await expect(page.locator('#graph path.link')).toHaveAttribute('d', /M/)
  await page.evaluate(() => { graphState.nodes = [...graphState.nodes, { id: 'c' }] })
  await expect(page.locator('#graph .node')).toHaveCount(3)
  await expect(page.locator('#graph [data-id="c"]')).toHaveText('c')
})
