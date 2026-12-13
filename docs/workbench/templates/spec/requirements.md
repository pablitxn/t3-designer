# SPEC-NNNN · {{Business capability}}

**Status** — `draft`

[Implementation and tests](tasks.md)

<!-- Use ASD-STE100 Simplified Technical English. Keep the same ID when you edit this feature. -->
<!-- Use the prompts as writing aids. Fill in what the case and prior decisions establish. -->
<!-- Ask only about a remaining choice, using its effect on the current workflow. -->
<!-- Check whether an existing spec already covers the user's goal. -->
<!-- Name the capability in business terms. Would the title and directory still fit if the policy changed? -->
<!-- Can a reader distinguish this goal from the closest related feature? -->
<!-- Replace each prompt. Repeat rows as needed. Remove unused sections and these comments. -->

## Purpose

**Who** — {{Who needs this feature?}}

**What** — {{What must the user be able to do?}}

**Why** — {{What problem does this solve? What happens if the user cannot do this?}}

## Scope

- **Includes** — {{Which actions and results does this feature cover?}}
- **Excludes** — {{Which similar cases are outside this feature?}}

## Business rules

<!-- State the current policy and its exceptions here. Use the terms that the user knows. -->
<!-- Explain which rule applies when two rules overlap. -->

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | {{When does the rule apply?}} | {{What must happen?}} | {{When does the result change?}} |

## Functional acceptance criteria

<!-- Give each case a stable ID. Cover the normal case and important exceptions. -->
<!-- Use results that the user can observe. -->

### AC-01 · {{Outcome}} (R-01)

- **Given** {{initial conditions}}
- **When** {{the user or an event starts the action}}
- **Then** {{observable result, including anything that must stay unchanged}}

## Related features

<!-- For each dependency, link to the owner's requirements.md. Keep the rule there. -->
<!-- Give the exact rule ID and all affected criteria in this spec. -->

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| {{SPEC-NNNN and relative link}} | {{R-NN}} | {{AC-NN}} | {{Which outcome must we check again?}} |

<!-- For context only, link to the feature without rule or criterion IDs. -->

**Context** — {{SPEC-NNNN and relative link}}

## Open questions

- {{Which business decision could change a rule or its acceptance criteria?}}
