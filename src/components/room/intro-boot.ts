import {
	ROOM_INTRO_CLASS,
	ROOM_INTRO_FAILSAFE_KEYFRAMES,
	ROOM_INTRO_PARAM,
	ROOM_INTRO_PENDING_CLASS,
	ROOM_INTRO_STORAGE_KEY,
} from "#/config/room";

const quote = (value: string) => JSON.stringify(value);

/**
 * Runs in <head>, before first paint, on every page load. The server
 * always renders the room, so if the door only appeared after hydration
 * the visitor would see the room, then the door over it, then the room
 * again. This script decides — before anything is painted — whether the
 * door intro will play, and if so puts two classes on <html> that the
 * stylesheet uses to draw the door and hold everything hidden until the
 * timeline takes over.
 *
 * It touches nothing but those classes and the session flag. React never
 * reads either while rendering, so server and client markup cannot differ.
 *
 * In order:
 *   - read and set the once-per-session flag (set on EVERY load, so a
 *     session that began on a section page never gets a late intro; if
 *     storage is unavailable the read fails closed to "not played");
 *   - bail unless this is the homepage, motion is allowed, and no dev tool
 *     is in use. Any width: phones walk in too;
 *   - add the classes;
 *   - when the CSS failsafe has run (JavaScript failed or was too slow),
 *     remove them, so class presence always means "intro still owed". Only
 *     while the hold is still on: if the timeline took over just as the
 *     failsafe's delay ran out, its queued animationend must not strip the
 *     intro out from under the running timeline.
 *
 * Deliberately not skippable: a stray click mid-swing would cut straight
 * to the room, which reads as a glitch rather than a skip.
 *
 * No comments in the string itself: ScriptOnce appends a statement to it.
 */
export const ROOM_INTRO_BOOT = `(function(){try{var c=document.documentElement.classList,q=location.search,f=/[?&]${ROOM_INTRO_PARAM}=/.test(q),s=false;try{s=sessionStorage.getItem(${quote(ROOM_INTRO_STORAGE_KEY)})==="1";sessionStorage.setItem(${quote(ROOM_INTRO_STORAGE_KEY)},"1")}catch(e){}if(s&&!f)return;if(location.pathname!=="/")return;if(!f&&/[?&](debug|calibrate)=/.test(q))return;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;c.add(${quote(ROOM_INTRO_CLASS)},${quote(ROOM_INTRO_PENDING_CLASS)});addEventListener("animationend",function(e){if(e.animationName===${quote(ROOM_INTRO_FAILSAFE_KEYFRAMES)}&&c.contains(${quote(ROOM_INTRO_PENDING_CLASS)}))c.remove(${quote(ROOM_INTRO_CLASS)},${quote(ROOM_INTRO_PENDING_CLASS)})})}catch(e){}})()`;
