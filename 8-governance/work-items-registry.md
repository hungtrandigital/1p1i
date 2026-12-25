# Work-Item Registry

**Purpose:** Cross-domain index of active work for products, services, commercial activity, delivery projects, software systems, finance, and operations. This is an index of work items, not a duplicate offering catalog or project record.

The offering catalog lives in [2-offerings](../2-offerings/README.md), delivery project records live in [delivery/projects](../delivery/projects/README.md), and software source lives in [systems](../systems/README.md). Use the IDs and metadata rules in [work-item-traceability.md](../0-agents/_core/work-item-traceability.md).

## Scope and relationship fields

Every indexed work item has a unique `id`, an owner, and a link to its source document. Read detailed status in that source. Folder paths use stable kebab-case slugs and the immutable IDs below belong in metadata and registry rows. Assign the applicable scope IDs:

| Field | Meaning | Required when |
|---|---|---|
| `offer_id` | Reusable product or service offering (`OFF-###`) | Work defines, markets, sells, or improves an offering |
| `offer_ids` | Multiple related offerings | Work or a delivery project spans several offerings |
| `project_id` | Specific delivery engagement (`PRJ-###`) | Work is scoped to a client or internal delivery project |
| `system_id` | Software system (`SYS-###`) | Work changes or operates a system |
| `system_ids` | Multiple related software systems | Work or a delivery project spans several systems |
| `parent_id` | Parent work item | Work is a child of an existing epic, slice, or task |
| `scope: portfolio` | Shared portfolio activity | Work spans the business but has no single offering, project, or system |

A service project may have `offer_ids` and `project_id` without a `system_id`. A product feature may have an `offer_id` and `system_id` without a `project_id`. Provide a parent work-item ID, at least one scope ID (including a nonempty `offer_ids` or `system_ids` list), or `scope: portfolio`. Cross-domain work does not need an invented product epic: set `parent_id: -` when it has no work-item parent, then provide its real scope. Use lists only when an item legitimately spans multiple offers or systems.

In the tables below, enter complete immutable IDs. Put a single ID or a comma-separated list such as `OFF-001, OFF-002` and `SYS-001, SYS-002` in the corresponding ID(s) cell. Put `portfolio` in Portfolio scope for shared activity. Use `-` for fields that do not apply. Keep the document path in Source; do not replace IDs with folder slugs.

## Active work

Add rows only for real work. Do not leave example work items in this live index.

| ID | Title | Domain | Parent ID | Offer ID(s) | Project ID | System ID(s) | Portfolio scope | Owner | Source |
|---|---|---|---|---|---|---|---|---|---|


## Cross-domain dependencies

Record relationships between work items that are not parent-child relationships, such as sales enablement for a service offering or a system change required by a delivery project.

| Work item ID | Related ID | Dependency / reason | Owner |
|---|---|---|---|

## Recently completed work

Keep recent completed work here for navigation, then retain its durable record in the owning domain and the [changelog](changelog.md).

| ID | Title | Domain | Offer ID(s) | Project ID | System ID(s) | Portfolio scope | Completed | Source |
|---|---|---|---|---|---|---|---|---|
| OPS-TASK-002 | Independent project startup | operations | - | - | - | portfolio | 2026-12-11 | [Source maintenance](reviews/independent-starter.md) |
| OPS-TASK-001 | Epic and system documentation navigation | operations | - | - | - | portfolio | 2026-12-08 | [Migration and verification](reviews/epic-system-navigation.md) |


## Registry rules

1. Create the source record in its owning domain first. For Epic, system and delivery work, use the [plan workflow](../0-agents/workflows/plan-management-workflow.md) to choose the owner.
2. Add or update the matching row here when the work item becomes active. The source record remains authoritative for details.
3. Use `related_ids` and the dependency table for work across domains. Do not force sales, partnerships, or service delivery under a product epic.
4. On completion, update status in the owning document and record the change in the relevant changelog. Move the row to Recently completed work for navigation.
5. Check links and ID uniqueness during routine documentation review.

## Pre-scope research notes

[RES-TASK-001](reviews/1p1ip-xu-nghe.md) · [Đề án Dấu ấn xứ Nghệ](../1-ideas/marketing/1p1ip-xu-nghe-dau-an-2027-2030.md) · [Thư ngỏ Word](../1-ideas/marketing/1p1ip-xu-nghe-thu-ngo-tai-tro.docx) · [Thư ngỏ PDF](../1-ideas/marketing/1p1ip-xu-nghe-thu-ngo-tai-tro.pdf) · [Triển khai sáng tạo](../1-ideas/marketing/1p1ip-xu-nghe-trien-khai-sang-tao.md) · [Insights and creative territories](../1-ideas/marketing/1p1ip-xu-nghe-insights-va-territories.md) · [Cái giỏ • motion draft](../1-ideas/marketing/1p1ip-xu-nghe-cai-gio-chuyen-dong-30s.mp4) · [Cái giỏ • 30-second internal animatic](../1-ideas/marketing/1p1ip-xu-nghe-cai-gio-30s.mp4) · [Creative review only](../1-ideas/marketing/1p1ip-xu-nghe-thu-y-tuong-sang-tao.pdf) · [Route C samples](../1-ideas/marketing/1p1ip-xu-nghe-lan-sau-gap-lai.pdf) · [11-page invitation and four appendix pages](../1-ideas/marketing/1p1ip-xu-nghe-doi-tac-chien-luoc.pdf) for review, 2026-12-25 · [1PERSON1IP Nghệ An creative strategy](../1-ideas/marketing/1p1ip-xu-nghe-chien-luoc.md) · In review, 2026-12-24 · Proposed owner role-marketing-expert. Three directions merged into one proposed direction, [Có tên, có người đáp](../1-ideas/marketing/1p1ip-xu-nghe-huong-hop-nhat.md), pending owner review. Owner's theme line developed on 2026-12-25 as [Khơi nguồn](../1-ideas/marketing/1p1ip-xu-nghe-khoi-nguon.md), also pending review. Direction the owner chose to explore on 2026-12-25, with a film outline: [Xứ Nghệ nuôi chữ](../1-ideas/marketing/1p1ip-xu-nghe-nuoi-chu.md). Programme-wide [communications plan](../1-ideas/marketing/1p1ip-xu-nghe-ke-hoach-truyen-thong.md) and draft [sponsorship prospectus](../1-ideas/marketing/1p1ip-xu-nghe-ho-so-tai-tro.docx) added on 2026-12-25, pending owner review. [Enterprise data track](../1-ideas/marketing/1p1ip-xu-nghe-doanh-nghiep-du-lieu.md) proposed separately. Earlier [plan](../1-ideas/marketing/1p1ip-xu-nghe.md) and [proposal](../1-ideas/marketing/1p1ip-xu-nghe-de-xuat-dong-hanh.docx) retained as reference only. [Co-funding supplement and integration decisions](../1-ideas/marketing/1p1ip-xu-nghe-duyet-dong-hanh.md) in review, 2026-12-25.

## Related documents

- [Offering catalog](../2-offerings/README.md)
- [Commercial](../4-commercial/README.md)
- [Delivery projects](../delivery/projects/README.md)
- [Implementation navigation and evidence](../3-technical/3.2-implementation/README.md)
- [Traceability rules](../0-agents/_core/work-item-traceability.md)
- [Changelog](changelog.md)
