"use strict";

async function chooseStudioTab() {
  if (!navigator.mediaDevices?.getDisplayMedia) throw Error("Hãy mở công cụ trong Chrome hoặc Edge để chia sẻ tab.");
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video:{displaySurface:"browser", frameRate:{ideal:120}, resizeMode:"none"},
      audio:false, selfBrowserSurface:"exclude", surfaceSwitching:"include", monitorTypeSurfaces:"exclude"
    });
  } catch (error) {
    throw Error(error.name === "NotAllowedError" ? "Chưa được cấp quyền chia sẻ tab." : "Trình duyệt chưa mở được bộ chọn tab.");
  }
  const track = stream.getVideoTracks()[0];
  const surface = track?.getSettings().displaySurface;
  if (!track || track.readyState === "ended" || (surface && surface !== "browser")) {
    stream.getTracks().forEach(item => item.stop());
    throw Error("Hãy chọn một thẻ trình duyệt trong cửa sổ chia sẻ.");
  }
  track.contentHint = "motion";
  return stream;
}
