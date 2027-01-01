# Clinical Platform release reporting

How the app counts Clinical Platform (CP) releases today. The requirements are QV-41 to QV-45, QV-49, QV-72, QV-81, QV-84 and QV-85. The code is in `src/cpReporting.ts` and `src/components/CpReportView.tsx`. Where this page and a requirement differ, the requirement is right.

## 1. What it answers

For a chosen period:

1. Which releases did QA/QE support?
2. Which releases were completed?
3. What is each release called?
4. Which signatures prove it?

## 2. Data it reads

| Connection | Needed | Gives |
|---|---|---|
| CP release folder (a tree query) | Yes | The Release containers, their folders and documents, and the approver slots |
| CP release names (`Release` and `Content`) | No | The release name. The counts work without it |

The app reads the whole tree. It does not filter the documents by month or by State.

## 3. What a release is

- A release is one work item of type **Release**, called the Release container.
- Each document belongs to the nearest Release container above it.
- Documents in asset folders count for the same release. Cupid 26.6 with twelve assets is one release.
- The app never groups releases by name, version or title.

## 4. What a QA/QE signature is

The document is an **Artifact** or a **Document**. One approver slot holds all three:

- a name;
- a valid date;
- one of these roles: QAQE for Software, Quality Engineer, QA, QE, QA/QE, QE Software.

Capital letters and extra spaces in the role do not matter. The app does not accept other spellings.

The approval date decides the month, in UTC. The document's State and its Author Approval Date play no part. An Artifact Review is not counted.

## 5. The counts

| Count | A release counts when | Does not count |
|---|---|---|
| **Supported** | Any document under it has a QA/QE signature in the period | A signature on another work item type |
| **Completed** | Its main Release Notes has a QA/QE signature in the period | The Release Notes of an asset |

- The **main Release Notes** is a document of Type *Release Notes*, directly in the container's *Reports* (or *Report*) folder.
- A release counts once in a period, however many signatures it has.
- A completed release is also a supported release. Do not add the two counts.
- *Completed* is a reporting rule. It does not prove that every document of the release is ready.
- **Clinical Platform Global** (container 614437) is shared work. The page lists it apart and does not count it.

Pulse Check and the Dashboard use the same counts.

## 6. The release name

1. The app reads the version from the container title: after an optional "Release", or after "Clinical Platform". It ignores a version in brackets.
2. It looks for that version in the names connection. Missing parts are zero: 26.2 is 26.2.0.0, but never 26.2.0.1.
3. The result decides the name:

| Names found for the version | Shown |
|---|---|
| One | Name and version, for example "Cupid 26.6" |
| None | The container title, or a name read from the title that is marked for review |
| More than one | The container title, with the names in conflict |

A title such as "PF2.0 Carpo-A12" gives the name and the number itself. It needs no names connection.

A name never changes a count.

## 7. What the page shows

- **Period:** Selected month, PI, Date range or All months.
- **Tiles:** releases in the period, Completed and Supported.
- **Releases table:** name, version, Release Notes signature, signed documents, hours and the matching QMS-0025 Feature. A row opens its signatures.
- **Shared activity:** Clinical Platform Global, listed apart.
- **Data issues:** see §8.
- **Export evidence CSV:** the signatures behind the counts.

## 8. Data issues

The page lists these with their work item IDs:

| Issue | Counted? |
|---|---|
| The document's parent is not in the data, or the parents form a loop | No |
| The document has no Release container above it | No |
| An approver slot has a date, but no name, no role or no readable date | No, for that slot |
| A QA/QE approval is on another work item type, such as a Folder | No |
| A release has more than one signed main Release Notes | Yes, check which one closes the release |
| The main Release Notes is also signed in another month | Yes, in both months, marked for review |
| The version cannot be read, or the names conflict | Yes, without a name |

## 9. Limits

These are accepted in LIM-12:

- The role list, the shared container and the version rule are fixed. Settings cannot change them.
- The app keeps no history of completions. A main Release Notes signed again in a later month counts as completed in that month too.
- Nobody can correct a release name in the app. Correct it in the source.
- The app does not report Release Notes that are outside the Reports folder.

## 10. How it is checked

The unit tests in `tests/cp-reporting.test.mjs` cover these rules (TC-QV-25, TC-QV-30, TC-QV-52). They use synthetic data only.

To check real numbers, compare one known month on the CP page with the signatures in Azure DevOps. Do not put real names or figures in this repository.
