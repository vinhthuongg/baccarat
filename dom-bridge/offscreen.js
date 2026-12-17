"use strict";

// A stream ID is valid only in the extension that acquired it. Keep the
// capture in this profile and send video and board data on the same peer.
const peers = new Map();

function closePeer(session) {
  if (peers.get(session.id) !== session) return;
  peers.delete(session.id);
  clearTimeout(session.deadline);
  clearTimeout(session.recovery);
  session.stream?.getTracks().forEach(track => track.stop());
  session.peer.close();
  chrome.runtime.sendMessage({target:"registry",type:"ended",id:session.id,tabId:session.tabId}).catch(()=>{});
}

function deliver(session, handle) {
  session.latest = handle;
  if (session.channel?.readyState === "open") session.channel.send(handle || "");
}

async function share({id,tabId,streamId,offer,documentId,handle}) {
  if (peers.has(id)) throw Error();
  const peer = new RTCPeerConnection({iceServers:[]});
  const session = {id,tabId,documentId,peer,latest:handle};
  peers.set(id,session);
  const stop = () => closePeer(session);
  session.deadline = setTimeout(stop,30000);
  peer.onconnectionstatechange = () => {
    clearTimeout(session.recovery);
    if (peer.connectionState === "connected") clearTimeout(session.deadline);
    if (peer.connectionState === "disconnected") session.recovery = setTimeout(stop,8000);
    if (peer.connectionState === "failed" || peer.connectionState === "closed") stop();
  };
  peer.ondatachannel = ({channel}) => {
    if (channel.label !== "board" || session.channel) return channel.close();
    session.channel = channel;
    channel.onclose = stop;
    channel.onmessage = event => { if (event.data === "stop") stop(); };
    if (channel.readyState === "open") deliver(session,session.latest);
    else channel.onopen = () => deliver(session,session.latest);
  };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video:{mandatory:{chromeMediaSource:"tab",chromeMediaSourceId:streamId,
        maxWidth:1920,maxHeight:1080,maxFrameRate:60}},audio:false
    });
    if (!peers.has(id)) {
      stream.getTracks().forEach(track=>track.stop());
      throw Error();
    }
    session.stream = stream;
    const track = stream.getVideoTracks()[0];
    track.onended = stop;
    track.contentHint = "motion";
    await peer.setRemoteDescription({type:"offer",sdp:offer});
    peer.addTrack(track,stream);
    await peer.setLocalDescription(await peer.createAnswer());
    // The local broker transports a complete description, no ICE trickle.
    if (peer.iceGatheringState !== "complete") await new Promise(resolve => {
      const timeout = setTimeout(resolve,3500);
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === "complete") { clearTimeout(timeout); resolve(); }
      };
    });
    if (!peers.has(id) || track.readyState !== "live") throw Error();
    return {ok:true,answer:peer.localDescription.sdp};
  } catch (error) {
    stop();
    throw error;
  }
}

chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if (sender.id !== chrome.runtime.id || sender.tab || message?.target !== "offscreen") return;
  if (message.type === "sessions") {
    reply({peers:Array.from(peers.values(),({id,tabId,documentId})=>({id,tabId,documentId}))});
    return;
  }
  if (message.type === "share") {
    share(message).then(reply,()=>reply({ok:false,error:"Không thể chia sẻ tab này. Hãy chọn lại tab và kiểm tra quyền của tiện ích."}));
    return true;
  }
  for (const session of peers.values()) {
    if (message.id && session.id !== message.id) continue;
    if (message.tabId != null && session.tabId !== message.tabId) continue;
    if (message.type === "stop") closePeer(session);
    else if (message.type === "snapshot") deliver(session,message.handle);
  }
  reply({ok:true});
});
