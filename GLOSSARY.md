# Write

A single-page, distraction-free plain-text editor for one person, used on desktop and mobile.

## Language

**Buffer**:
The text currently in the editor, autosaved in the browser. There is exactly one.
_Avoid_: Document, note, draft

**Line**:
A run of text between two newlines. In prose, a whole paragraph is one **Line**, however it wraps on screen.
_Avoid_: Row, paragraph (when talking about line operations)

**Previous**:
The **Buffer** as it was just before incoming text replaced it, kept so the replacement can be undone. At most one exists.
_Avoid_: Backup, history

**Open file**:
A file on disk that the **Buffer** is currently associated with, so saving goes back to it: in place where the browser allows, otherwise as a download under the same name.
_Avoid_: Current file, document

**Share link**:
A URL that carries a complete snapshot of the **Buffer** in its fragment, used to move text between devices by hand.
_Avoid_: Permalink, sync link

**Payload**:
The encoded snapshot inside a **Share link**, starting with a version tag.
_Avoid_: Hash, blob
