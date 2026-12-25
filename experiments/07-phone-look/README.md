# The phone app's new look (preview)

A clickable preview, not the app. One lit 3D record stays on screen and the camera moves round it:
the dial on Tune in, the song on Now Playing, the sun on the road, one big button in Ride.
Everything in `ride/` is a copy of `web/ride/`. Serve this folder (`phone-look`, port 5182).
In the app the record would be drawn by our own Kotlin view (OpenGL ES), with no new library.
