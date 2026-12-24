# There Trial

A small Windows program for There's *Product Submission Review* page. It gets trial copies of the items in review without opening a tab for each one, and it shows your own submissions.

### [Download There_Trial.zip](https://github.com/KidJB/there-trial/releases/latest/download/There_Trial.zip)

![The list of items in review, with buttons to get trial copies and to approve items you tried](pictures/list.png)

This is an unofficial tool made by a There member. It is not made or supported by There. The people and developers in the pictures are made up.

## What you need

- Windows 10 or 11
- Chrome or Edge
- A There account that can open the review page

You don't have to install anything else.

## Installing it

You only do this once.

### Step 1: Download and unzip it

1. Download **[There_Trial.zip](https://github.com/KidJB/there-trial/releases/latest/download/There_Trial.zip)** (about 12 MB).
2. Right-click the file and choose **Extract All**. Pick a place where it can stay, for example your Documents folder.

Don't start it from inside the zip. It has to be unzipped first.

### Step 2: Start it

1. Open the **There_Trial** folder and double-click **There Trial.exe**.
2. Windows may say **Windows protected your PC**. It says that about programs without a paid publisher certificate, and There Trial has none. If you downloaded it from this page, click **More info** and then **Run anyway**.
3. Click **Add a person** and type your name. It is only for the list on your PC.

   <img src="pictures/start-window.png" width="420" alt="The first window, with a list of people, Add a person and Add to desktop">

4. There's own sign-in page opens. Sign in with your There account, and the list appears.

Tip: click **Add to desktop** in the first window to get a There Trial icon on your desktop. Keep the files in the folder together, because There Trial.exe needs them.

## Using it

1. Log in to There (the 3D world), so the copies have somewhere to go.
2. Click **Get next 10** or **Get copy**. The copies go to your inventory and last about 15 minutes.
3. Try each item. If it is fine, click **Tried, OK**.
4. Click **Approve the ... I tried** to approve the ones you marked.

### Everything by one developer

Type `@` and their name in the search box, or click the `@name` beside an item.

![The search box with @TikiTina, showing only the items by that developer](pictures/search-by-developer.png)

### My Submissions

Click your name at the top right, then **My Submissions**. It shows your own pending and approved items.

![My Submissions, with a Pending and an Approved tab](pictures/my-submissions.png)

To take a pending item out of review, click **Cancel** beside it. It asks first, because it can't be undone.

<img src="pictures/cancel.png" width="640" alt="The question before a submission is cancelled, with the buttons Keep it and Yes, cancel it">

### Other things

| To do this | Do that |
| --- | --- |
| Find items by name | Type part of the name in the search box |
| Get another copy of one item | Click **Get copy** beside it |
| Approve one item | Click **Approve...** beside it |
| Switch to someone else | Click **Switch user** |

`README.txt` in the folder explains every button.

## Updates

There Trial looks for a new version when it starts. When there is one, click **Update now**. Your sign-in and marks stay.

**Do you have the older kind that starts with `Start There Trial.bat`?** It keeps working and gets the same updates. To change to There Trial.exe:

1. Close There Trial.
2. Download the new zip, right-click it and choose **Extract All**.
3. As the place, choose the folder that your old There_Trial folder is **in**, for example Documents. Let Windows replace the files.

Your names, sign-ins and marks stay.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "There Trial.exe needs the other files that came with it." | Unzip the download first (step 1), and start it from the new folder. |
| "Windows protected your PC" | Click **More info**, then **Run anyway**. |
| Windows blocks it and there is no **Run anyway** | That PC has Smart App Control switched on, which only allows programs with a certificate or ones Windows knows. There Trial can't run there. |
| "Python was not found on this PC." or "A part is missing." | You have the older kind with the .bat file. Change to There Trial.exe, see [Updates](#updates). |
| "Neither Chrome nor Edge was found on this PC." | Install one of them. |
| "... window is open already." | Look for the window on the taskbar. |
| The list stays empty | Click **Show There's page** to see whether There shows any items. |

## Good to know

- You type your password on There's own page. The program never sees or saves it.
- It never approves or cancels anything by itself. You can't approve your own items with it, because There's rules don't allow that.
- It keeps you signed in on your PC. **Never share the folders `browser_profile` and `people` or the file `people.json`.** To give the program to someone, send them the download link instead.
- There Trial.exe only starts the program. The folder `python` holds the official Python 3.11 it runs on, with its license. It isn't installed on your PC, and a Python you already have isn't touched.
- To remove it, delete the There_Trial folder and the desktop icon.
