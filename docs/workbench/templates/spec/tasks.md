# SPEC-NNNN · {{Business capability}} · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

<!-- Use ASD-STE100 Simplified Technical English. Copy the ID and capability name from requirements.md. -->
<!-- Replace each prompt. Repeat rows as needed. Remove unused sections and these comments. -->

## Technical context

{{Describe the current behavior. Link to the relevant code, contracts and ADRs.}}

{{Identify constraints and dependencies. Check the related features in requirements.md.}}

<!-- For a change to rules, functional criteria or contracts, identify the affected items. -->
<!-- Record the human review before implementation. Keep technical work within its authorized scope. -->

## Design and execution

{{Describe the proposed changes to components, data or interfaces. Explain why they fit the constraints.}}

{{Describe the order of operations. Include failure handling and recovery when applicable.}}

## Tasks

<!-- Use one action per task. Keep task IDs stable when you edit the plan. -->

- [ ] **T-01** · {{Change a specific component. State the expected result.}} (AC-01)
- [ ] **T-02** · {{Add or update a test for the expected result.}} (AC-01)

## Technical acceptance criteria

<!-- Use the AC IDs in requirements.md. Specify a measurable result for each technical check. -->

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | {{Which state or event must the test create?}} | {{What must the system do or preserve?}} |

## Verification

<!-- Map each AC and TC to an automated test. Include checks for affected features. -->
<!-- Add an E2E test for each visible flow. Check what the user sees. -->
<!-- Record the command and environment once if tests share them. Identify any test doubles. -->
<!-- Keep gaps explicit. Manual checks can supplement the automated results. -->

| Criteria | Automated test and command | Environment, result and limits |
| --- | --- | --- |
| AC-01, TC-01 | {{Which test checks the result?}} | {{Result and evidence link, or “Not run”}} |
| AC-01 | {{Which E2E test checks the visible flow?}} | {{Result and evidence link, or “Not run”}} |
