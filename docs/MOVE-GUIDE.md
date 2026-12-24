# Moving the app to a new repository (MG-DPH-001)

The steps to move the app to a new GitHub repository, owner or web address without losing anyone (MOV-01…MOV-06,
MOV-08). What a new owner must know besides the move is in [HANDOVER.md](HANDOVER.md).

## 1. Choose the way

| Way | The old web address | Use it when |
|---|---|---|
| **A. Copy** to a new repository; the old one stays online for a while | Keeps working and shows "This app has moved" | Recommended: nobody is cut off |
| **B. Transfer** the repository on GitHub | GitHub Pages does not redirect it, so people who open it no longer reach the app | There may be only one repository |

The team's data does not move: it is in its own Git storage repository, and both copies of the app read it.

You need: admin rights on both repositories, the **Tool Owner** role in the app, and a day on which nobody is closing a month.

## 2. Way A: copy

**Prepare the new repository**

1. Create the new, empty repository on GitHub.
2. Copy the code with its history and version tags: `git clone --bare <old address>`, then in that folder
   `git push --mirror <new address>`. Releases and pull requests are not copied.
3. In the new repository set **Settings → Pages → Source: GitHub Actions**.
4. Under **Settings → Secrets and variables → Actions → Variables** add `BUILD_WINDOWS_INSTALLER`,
   `BUILD_MACOS_INSTALLER` and `ALLOW_UPDATE_SOURCE_CHANGE` with the values of the old repository.
5. Under **Settings → Actions → General** check that workflows may run. A branch rule on `main` must let the workflow
   push its release commit.

**Build it there**

6. In one pull request in the new repository, change the built-in repository name in the files listed in
   [HANDOVER.md](HANDOVER.md) §2, with a change note. Merge it.
7. Wait until the workflow is green. Check that the release `desktop-latest` holds the installers.
8. Open the new web address, connect your Git storage and Azure DevOps, and check two pages you know well.

**Tell everyone**

9. Open the app at the **old** web address (not the new one: an address equal to the copy you are in is saved as "not moved").
10. Go to **Admin → Pages & reports → App address → Edit…**. Enter the new **Web address** and **GitHub repository**, then
    **Save to Git**.
11. Check at the old address: the yellow line **This app has moved to …** shows, and the links under **Desktop app** go to
    the new repository.
12. Also publish a broadcast (**Admin → Pages & reports → Broadcasts**) and send an e-mail. Copies without Git storage and
    old versions do not show the yellow line.

**Close the old one**

13. Keep the old repository and its web address online until everyone has moved. Then archive the old repository. Keep its
    `desktop-latest` release while old desktop apps are in use.

## 3. Way B: transfer

1. Do step 12 first, with the date of the transfer: after it the old address can no longer show a notice.
2. Transfer the repository on GitHub (**Settings → General → Transfer ownership**).
3. Do steps 3 to 8. GitHub decides what a transfer keeps, and that can change: check its documentation.
4. In a desktop app or another copy that still runs at an old address, do steps 9 to 11. If there is none, skip them.

## 4. What each person does

1. Open the new address and bookmark it.
2. A new web address is a new place for the browser. Enter again: the work e-mail (**My settings**), the Git storage token
   and the Azure DevOps PATs. They are never copied for you.
3. Data that is only in the old browser and not in Git: at the old address choose **Admin → Data & history →
   Backup and restore → Export current JSON backup**, then restore that file in the same place at the new address.
   Personal User Story templates are not in the backup: copy their text.
4. Desktop app: download and run the installer from the new address **once**. After a copy (way A) the build numbers start
   again at 1, so an installed desktop app says it already has the latest build and does not update by itself (LIM-805).

## 5. Undo

At the old address open **App address → Edit…**, enter the old web address and repository again and choose **Save to Git**. The
yellow line disappears at each person's next start. No data has to be restored.

## 6. Try it first

Do steps 9 to 11 with a private test data repository connected under **My settings → Connections**, in a private
browser window. In the team's real data repository everyone sees the notice.

## 7. Checklist

- [ ] New repository: Pages, variables and workflow rights set
- [ ] Built-in repository name changed, workflow green, `desktop-latest` published
- [ ] New address opened and two known pages compared
- [ ] App address saved from the old address; the yellow line and the download links checked
- [ ] Broadcast and e-mail sent
- [ ] Desktop users installed once from the new address
- [ ] Old repository archived after everyone moved
