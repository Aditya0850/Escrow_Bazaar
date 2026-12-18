# Graph Report - Escrow_Bazaar  (2026-12-18)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 48 nodes · 62 edges · 9 communities (6 shown, 3 thin omitted)
- Extraction: 84% EXTRACTED · 16% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d525df17`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- deploy-prototype.yml
- deploy
- steps
- app.js
- on
- initEventListeners
- closeMobileMenu
- init
- toggleMobileMenu

## God Nodes (most connected - your core abstractions)
1. `initEventListeners()` - 9 edges
2. `closeMobileMenu()` - 5 edges
3. `deploy` - 5 edges
4. `steps` - 5 edges
5. `toggleMobileMenu()` - 4 edges
6. `permissions` - 4 edges
7. `steps` - 4 edges
8. `handleCtaClick()` - 3 edges
9. `handleMobileMenuKeydown()` - 3 edges
10. `init()` - 3 edges

## Surprising Connections (you probably didn't know these)
- `initEventListeners()` --indirect_call--> `handleCtaClick()`  [INFERRED]
  prototype/app.js → prototype/app.js  _Bridges community 3 → community 5_
- `initEventListeners()` --indirect_call--> `closeMobileMenu()`  [INFERRED]
  prototype/app.js → prototype/app.js  _Bridges community 5 → community 6_
- `initEventListeners()` --indirect_call--> `toggleMobileMenu()`  [INFERRED]
  prototype/app.js → prototype/app.js  _Bridges community 5 → community 8_
- `init()` --calls--> `initEventListeners()`  [EXTRACTED]
  prototype/app.js → prototype/app.js  _Bridges community 5 → community 7_
- `toggleMobileMenu()` --calls--> `closeMobileMenu()`  [EXTRACTED]
  prototype/app.js → prototype/app.js  _Bridges community 6 → community 8_

## Import Cycles
- None detected.

## Communities (9 total, 3 thin omitted)

### Community 0 - "deploy-prototype.yml"
Cohesion: 0.22
Nodes (8): concurrency, cancel-in-progress, group, name, permissions, contents, id-token, pages

### Community 1 - "deploy"
Cohesion: 0.22
Nodes (9): runs-on, environment, needs, runs-on, name, url, jobs, build (+1 more)

### Community 2 - "steps"
Cohesion: 0.29
Nodes (8): steps, steps, id, name, run, uses, with, path

### Community 4 - "on"
Cohesion: 0.40
Nodes (5): on, push, workflow_dispatch, branches, paths

### Community 5 - "initEventListeners"
Cohesion: 0.50
Nodes (4): handleAnchorClick(), handleHeaderScroll(), handlePricingToggle(), initEventListeners()

### Community 6 - "closeMobileMenu"
Cohesion: 0.67
Nodes (3): closeMobileMenu(), handleMobileMenuKeydown(), scrollToElement()

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `jobs` connect `deploy` to `deploy-prototype.yml`?**
  _High betweenness centrality (0.227) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `initEventListeners()` (e.g. with `closeMobileMenu()` and `handleAnchorClick()`) actually correct?**
  _`initEventListeners()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Why does `deploy` connect `deploy` to `steps`?**
  _High betweenness centrality (0.165) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `closeMobileMenu()` (e.g. with `app.js` and `initEventListeners()`) actually correct?**
  _`closeMobileMenu()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Why does `build` connect `deploy` to `steps`?**
  _High betweenness centrality (0.104) - this node is a cross-community bridge._