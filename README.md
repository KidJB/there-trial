# There Trial

A small Windows program for There's *Product Submission Review* page. It gets trial copies of the items in review without opening a tab for each one, and it shows your own submissions.

### [Download There_Trial.zip](https://github.com/KidJB/there-trial/releases/latest/download/There_Trial.zip)

![The list of items in review, with buttons to get trial copies and to approve items you tried](pictures/list.png)

This is an unofficial tool made by a There member. It is not made or supported by There. The people and developers in the pictures are made up.

## What you need

- Windows 10 or 11
- Chrome or Edge
- A There account that can open the review page

## Installing it

You only do this once.

### Step 1: Install Python

1. Click **Start**, type `PowerShell` and open **Windows PowerShell**.
2. Copy this line, paste it into the window (right-click pastes) and press **Enter**:

   ```powershell
   winget install -e --id Python.Python.3.11
   ```

3. If it asks whether you agree to the terms, read them, then type `Y` and press **Enter**.
4. Wait until it says it was installed. Then **close the PowerShell window**.

Do you have Python already? Then skip this step. There Trial is tested with Python 3.11.

### Step 2: Add the one part Python is missing

1. Open **Windows PowerShell** again. It has to be a new window, or it won't find Python yet.
2. Paste this line and press **Enter**:

   ```powershell
   python -m pip install websocket-client
   ```

3. When it says `Successfully installed websocket-client`, close the window.

### Step 3: Download and unzip There Trial

1. Download **[There_Trial.zip](https://github.com/KidJB/there-trial/releases/latest/download/There_Trial.zip)**.
2. Right-click the file and choose **Extract All**. Pick a place where it can stay, for example your Documents folder.

Don't start it from inside the zip. It has to be unzipped first.

### Step 4: Start it

1. Open the **There_Trial** folder and double-click **Start There Trial.bat**.
2. Windows may warn you, because the file came from the internet. Click **Run**, or **More info** and then **Run anyway**. The files are plain text, so you can look inside them first.
3. Click **Add a person** and type your name. It is only for the list on your PC.

   <img src="pictures/start-window.png" width="420" alt="The first window, with a list of people, Add a person and Add to desktop">

4. There's own sign-in page opens. Sign in with your There account, and the list appears.

Tip: click **Add to desktop** in the first window to get a There Trial icon on your desktop.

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

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Python was not found on this PC." | Do step 1. If you just did, restart the PC and try again. |
| "A part is missing." | Do step 2. |
| PowerShell doesn't know `winget` | Get the **Windows installer (64-bit)** from [python.org](https://www.python.org/downloads/release/python-3119/). On its first screen, tick **Add python.exe to PATH**. |
| `python` opens the Microsoft Store | Close PowerShell and open a new window. If it still happens, do step 1 again. |
| "Neither Chrome nor Edge was found on this PC." | Install one of them. |
| "... window is open already." | Look for the window on the taskbar. |
| The list stays empty | Click **Show There's page** to see whether There shows any items. |

## Good to know

- You type your password on There's own page. The program never sees or saves it.
- It never approves or cancels anything by itself. You can't approve your own items with it, because There's rules don't allow that.
- It keeps you signed in on your PC. **Never share the folders `browser_profile` and `people` or the file `people.json`.** To give the program to someone, send them the download link instead.
- To remove it, delete the There_Trial folder and the desktop icon.
