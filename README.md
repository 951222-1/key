# 翡翠齒輪心臟：森之鎖匠的試煉

[公開遊戲](https://951222-1.github.io/key/)

[遊戲流程架構圖](./遊戲流程架構.md)

以 Webcam 手勢或滑鼠探索森林迷宮、解開機械鎖，尋找師父並決定森林與村莊的命運。

## 英文配音與音樂

- **85 段英文配音**，保留繁體中文字幕與信件原文。
- SYLVA 採第二輪核可的 A 組 Ava 美式女聲、正常語速；師父保留原 A 組 Ryan 英式男聲。
- 森林探索配樂可循環播放；角色說話時自動降低配樂與音效。
- 提供重播、停止朗讀與全部靜音；音檔暫時無法播放時保留文字並繼續遊戲。

進入遊戲後先選擇「滑鼠模擬」或「啟動鏡頭」，瀏覽器才會啟用聲音。

### 音檔與說明

- [完整中英文台詞表](docs/audio-script.zh-TW.md)
- [聲音更新與驗證說明](docs/audio-release.zh-TW.md)
- [全部英文語音 MP3](public/audio/voice/)
- [循環背景音樂 OGG](public/audio/music/forest_loop.ogg)
- [配樂原始 WAV](audio-auditions/en-v1/forest_clockwork_loop.wav)
- [聲線、時長與檔案校驗清單](public/audio/manifest.json)

語音為合成配音；音樂為本機原創編排的合成音色。自動化測試不代表真人攝影機、完整真人通關或實際喇叭聽感已驗收。

## 本機執行

```bash
npm ci
npm test
npm run dev
```

## 建置與發布

```bash
npm run build
```

推送至 `main` 後，由既有 GitHub Actions 工作流程建置並發布 GitHub Pages。音檔已存放在專案內，遊玩時不需要呼叫文字轉語音服務。
