# PINBALL ARCADE　衝突演出

30台とエディターのテストプレイで共通の演出を使います。最初の画面上段から台を選び、下の「発射」か Space を押してください。球が下のフリッパーに来たら、左は左矢印か Z、右は右矢印か / で打ち返します。

| 上段の入口 | 最初の発射 | 注目するところ |
| --- | --- | --- |
| 23 サンダー・リンク | 左 | バンパーの後に電流が走ります。次の放電では5体をつなぎ、撃破した2体に各200点が出ます。 |
| 22 ブラスト・チェーン | 標準 | 赤い球の衝突点に爆炎と外周の輪が出ます。1回目は周囲の敵の耐久ゲージが減ります。 |
| 16 プリズム・スプリット | 標準 | 3球が別々に光跡を引きます。3基の点灯で1,000点のボーナスが出ます。 |

上段の23番と[5体連鎖を試す直通リンク](https://tomtomyoung.github.io/Pinball/?table=action-spark&aim=left)では発射方向を左に合わせます。直通リンクは aim=left で左、aim=right で右、それ以外は標準です。発射前に方向を選び直せます。音・演出の「演出を軽減」をオンにすると、動画、光跡、脇のランプと浮き上がる加点表示を止めます。得点と全点灯は上部の表示で確認できます。起動時は端末の動きを減らす設定を使います。ミュート、効果音量、BGM音量は独立です。

## 打球の強さと連鎖

レールでは球と接触面の相対速度で火花の飛距離が変わります。フリッパーの光は支点から実際に振った角度まで残り、速い球は長い軌跡を引きます。1.2秒以内に次のバンパーに当てると音程が上がり、3回目から連続ヒット数が出ます。ヒット数による得点倍率はありません。

電撃は最初の敵に落ちてから次の敵まで32ミリ秒ずつ進みます。撃破の光と加点表示は各到達時刻に始まります。得点の計算と耐久値の変更は従来どおり同じ物理更新で行います。爆発では中心の火球から火花が外へ飛び、細い外周線が実際のダメージ範囲を示します。

`src/impact.js` の `ImpactStage.style` で発光色、広がり、火花の数、反動、持続時間を調整できます。光源は最大48、火花は最大220、反動は最長0.24秒です。揺れと光は「演出を軽減」で止まります。効果音は `src/feedback.js` の `accentSound` で AIMusic の素材を重ねます。ミュート、音量と同時発音数の上限は共通です。

## 編集する場所

[DotEditor](https://tomtomyoung.github.io/DotEditor/animation.html) の画像版を [戦闘演出スタジオ](https://tomtomyoung.github.io/DotEditor/battle.html) の visual でシートに展開しました。16作例の全540コマを保持し、ゲームでは各打点以降の計400コマが再生対象です。実際に画面へ出るコマ数は表示速度で変わります。音は [AIMusic](https://tomtomyoung.github.io/AIMusic/nodes.html) の専用グラフ11点とスタジオの素手、雷魔法の打撃音を使用します。BGMは従来曲です。

| 動作 | 画像の名前 | 音の名前 |
| --- | --- | --- |
| 発射・解放 | launch | launch |
| 壁・レール | tap | tap |
| フリッパー | paddle | paddle |
| バンパー | bell | bell |
| 打撃 | heavy | heavy |
| 防御 | guard | guard |
| 貫通 | bore | bore |
| 爆風 | blast | blast |
| 撃破 | kill | kill |
| 電撃の始点 | spark | spark |
| 連鎖先・弾種変更 | arc | 始点に spark と blast、終点に guard。弾種変更は split |
| 全点灯・目標達成 | gold | gold |
| ワープ・捕獲・出現 | warp | warp。出現時は無音 |
| ブロック破壊 | shards | kill |
| 分裂 | split | split |
| ばね | pulse | paddle |

演出の大きさ、時間、音量の配分は `src/feedback.js` の `PinballFeedback.cues` にあります。`assets/fx/manifest.json` が打点、コマの長さ、音の立ち上がりとファイルのハッシュを保持します。`assets/fx/edit/` の各 .nodes.json は AIMusic で開けます。

### スタジオで変えた絵や音を試す

スタジオで「素材の編集」から画像や命中音を差し替え、打点を調整して「Phaser 3 出力」を保存します。次はバンパー用のファイルを bell.zip として保存した例です。リポジトリのルートで実行します。

```sh
python tools/build-game.py --cue bell=bell.zip --out my-pinball.html
python tools/build-game.py --cue spark=spark.zip --variant node --out my-spark.html
```

画像版が標準です。複数の変更は --cue を続けて指定します。差し替え先は表の画像名です。arc、shards、pulse は画像だけを置換し、他の13点では同名の命中音も置換します。別の演出がその音を使う場合も差し替えが反映されます。

入力は battle-cue v1 のシート、コマの長さと peak、impact.wav と最初の命中音の anchorMs です。再生開始はゲームの衝突時刻です。スタジオのキャラクター、立ち絵、声、予備動作、独自のダメージ値や画面停止、音量設定は取り込みません。音源は48 kHz・16 bit PCMのWAV、30秒以内。シートは各辺4,096 px以下、1,600万画素以内です。

### 再生成

配布用の index.html は従来どおり Phaser 3.60.0 のみ CDN を利用します。依存を入れた後で tools/offline.py を使うと、Phaser とライセンスも内包したオフライン版を生成できます。

```sh
npm ci
python tools/build-game.py
python tools/offline.py Pinball-FX.html
npm test
npm run test:feedback
```

素材を作り直す場合だけ、Pinball と同じ親フォルダーに DotEditor（9ffac904）、AIMusic（d3e93f67）を用意し、次を実行します。通常のビルドは収録済み素材を使います。

```sh
npm install --no-save fflate@0.8.2
npx playwright install chromium
node tools/render-fx.cjs
python tools/build-game.py
```

PINBALL_RENDER_DIR を指定すると別の出力先に書けます。PINBALL_EDIT_DIR を指定すると、DotEditor で編集できるレイヤー付き .dot.json も書き出します。検証用の Chromium は PINBALL_BROWSER_EXECUTABLE で指定できます。

## 検証記録

2026年12月29日。基準は TomTomYoung/Pinball の b2d6bf3a7e65647b0b135c96b2d8ce98222622a5。台データ、保存形式、クリア条件を維持。全30台で左、標準、右からそれぞれ240刻み、同じフリッパー操作を与えました。計21,600刻みで生存球の位置・速度・半径・弾種、残球、得点、乱数状態、物体の生存・耐久・充填値が一致しました。別途、オフライン版を Chromium で全30台、各205刻み動かし、切替後と終了時の描画、テクスチャ、リスナー、エラーを確認しました。

デスクトップは Chromium の1280×900、倍率100%、初期画面の中央（640,450）から上段23番を選び、左向きのまま発射。2クリック、スクロール0回、実際に発生した pointermove の座標差の合計は約1,070 CSS pxでした。Spaceでも発射できます。タッチは同じブラウザの390×844で上段16番から発射まで2タップ、スクロール0回です。実機のタッチ操作やスピーカー固有の遅延は未測定です。
