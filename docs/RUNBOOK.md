# Running the wall

## Going live (once, a few days before)

The new pages and the new Firebase rules only work together, so do steps 2 and 3 one after the other. The wall won't work in between.

1. In the [Firebase console](https://console.firebase.google.com), open **Realtime Database > Rules**. Copy the rules that are there now into a note, in case you want to go back. Your host ID is in them. It is also under **Authentication > Users**, as User UID.
2. Merge the pull request. GitHub updates the site by itself, usually within a few minutes.
3. Open [database.rules.json](../database.rules.json) and copy all of it into the Rules box. Replace every `HOST_UID` with your host ID, keeping the quote marks. Press **Publish**.
4. Open `admin.html` on your phone and sign in. If it says "No access", the ID in the rules is wrong, and the page shows the right one.
5. Send a message from another phone and check it arrives.

To undo all this, revert the pull request and paste the old rules back.

## Setting up the laptop (before guests arrive)

1. Plug in the power and the HDMI cable.
2. In Windows power settings, set **sleep** and **turn off screen** to never while plugged in, and **closing the lid** to do nothing.
3. Turn on **Do not disturb**, so private notifications never show on the TV. Pause Windows updates.
4. In Chrome or Edge, open `admin.html` and sign in. Open **Set up and clear** at the bottom, then **TV screen**.
5. Double-click the page for full screen. Close the lid and check the TV stays on.
6. Sign in to `admin.html` on your phone too, and keep the page handy.
7. Press **Delete all messages** to clear out the test messages.
8. Scan the code from the sofa. Print a couple of copies in case people crowd the TV.

## During the party

| You want to | Do this on your phone |
| --- | --- |
| Take one message down | **Remove**. Tap **Undo** if you hit the wrong one |
| Take everything down right now | **Hide the wall**. Tap it again to bring it back |
| Stop people posting | **Stop new messages**. The TV carries on |
| Ask a question or announce food | Type it under **Line on the TV**, then **Show** |

The midnight countdown starts by itself at 23:50.

## If something goes wrong

- **Small red dot in the corner of the TV:** the laptop lost its internet. Messages keep repeating, and it catches up by itself.
- **The TV page is stuck or blank:** refresh it. Nothing is lost.
- **"This screen isn't signed in":** sign in on `admin.html` on the laptop, then open the TV page again.
- **A phone says "No signal. Still trying":** the message sends itself when signal comes back.

## Afterwards

Press **Delete all messages**. People were told no names are attached, so don't keep them.
