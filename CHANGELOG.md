# Changelog

## 1.5.0-local.1 — Server group membership

- Open **Groups → Group membership by server** to see which visible groups contain each visible server. Filter for servers in no visible group or in multiple groups, and search the inventory by server name. The inventory includes disabled servers and recognizes legacy and current group configurations.
- Counts use the complete lists already loaded by the dashboard. When either list is unavailable, the inventory displays its status.

## 1.4.0-local.1 — Group context budgets

- Set a token budget while creating or editing a group. Compare upfront Direct definition estimates for the saved and draft selections, jump to the largest contributors, and adjust capabilities before saving. The editor offers a 30% reduction target for measured saved groups. A budget applies to the current editing session.
- Download a local JSON comparison of measured token estimates, percentage change and budget headroom. The report contains aggregate figures and identifies its selection as a draft.
- Incomplete catalog coverage is identified separately from zero tokens. Costs for equally named tools and prompts are counted separately.

## Unreleased — local iteration v1.3.2-local.1

Based on the v1.3.2 upstream sync.

- Groups: filter the already loaded group list by name or description, with a live result count, a clear action, and a distinct no-match state. The search is local to the page and does not change group configuration or access.
- Groups: wrap the page header's action buttons on narrow screens.
