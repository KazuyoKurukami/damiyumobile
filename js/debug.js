/* ?debug=1 调参面板
 * - 实时修改 DMY.Config 中的参数（游戏逻辑只读取该对象）
 * - 快捷调试操作（下一波 / 清空敌机 / 加命 / 满技能 / 无敌 / 重开）
 * - 导出当前配置为 JSON（下载 / 复制 / 文本回退）
 * - 不依赖 fetch / ES Module，file:// 下可用
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});
  const U = DMY.Utils;

  const GROUPS = [
    {
      title: '玩家与手感',
      open: true,
      items: [
        { path: 'player.speed', label: '左右移动速度', min: 60, max: 420, step: 5, unit: 'px/s' },
        { path: 'player.fireCooldownFrames', label: '开火冷却（射速）', min: 2, max: 40, step: 1, unit: '帧' },
        { path: 'player.maxBullets', label: '同屏子弹上限', min: 1, max: 24, step: 1, unit: '发' },
        { path: 'player.bulletSpeed', label: '玩家子弹速度', min: 200, max: 1000, step: 10, unit: 'px/s' },
        { path: 'player.invincibleFrames', label: '受击无敌时间', min: 0, max: 360, step: 5, unit: '帧' },
        { path: 'player.respawnDelayFrames', label: '重生出现延迟', min: 0, max: 180, step: 2, unit: '帧' },
        { path: 'player.hitW', label: '玩家核心碰撞宽', min: 4, max: 30, step: 1, unit: 'px' },
        { path: 'player.hitH', label: '玩家核心碰撞高', min: 4, max: 40, step: 1, unit: 'px' },
        { path: 'player.respawnClearRadius', label: '受击时清弹半径', min: 0, max: 260, step: 5, unit: 'px' },
        { path: 'player.startingLives', label: '初始命数', min: 1, max: 5, step: 1, unit: '条', note: '重开生效' },
        { path: 'player.extraLifeFirstScore', label: '首次奖命分数', min: 0, max: 200000, step: 1000, unit: '分', note: '0=关闭；奖命无上限' },
        { path: 'player.extraLifeEveryScore', label: '之后每隔多少分再奖命', min: 0, max: 200000, step: 1000, unit: '分', note: '0=仅一次；奖命无上限' }
      ]
    },
    {
      title: 'U 技能：蜜糖风暴',
      open: false,
      items: [
        { path: 'skill.energyRegenPerSecond', label: '每秒自动恢复能量', min: 0, max: 20, step: 0.5, unit: '点/秒' },
        { path: 'skill.radius', label: '冲击波半径', min: 120, max: 720, step: 10, unit: 'px' },
        { path: 'skill.damage', label: '冲击波伤害', min: 1, max: 5, step: 1, unit: '点' },
        { path: 'skill.ringFrames', label: '扩散时长', min: 5, max: 90, step: 1, unit: '帧' },
        { path: 'skill.invincibleFrames', label: '释放后无敌', min: 0, max: 180, step: 5, unit: '帧' }
      ]
    },
    {
      title: 'L 技能：散弹（独立充能）',
      open: false,
      items: [
        { path: 'spread.energyCost', label: '每发散弹消耗的散弹能量', min: 0, max: 100, step: 5, unit: '点' },
        { path: 'spread.maxStored', label: '最多储存散弹发数', min: 1, max: 20, step: 1, unit: '发' },
        { path: 'spread.energyPerNormalHit', label: '普通子弹命中充能（散弹）', min: 0, max: 20, step: 1, unit: '点' },
        { path: 'spread.energyRegenPerSecond', label: '散弹能量每秒自动恢复', min: 0, max: 20, step: 0.5, unit: '点/秒' },
        { path: 'spread.bullets', label: '每架一次散射子弹数', min: 3, max: 9, step: 2, unit: '发' },
        { path: 'spread.halfAngle', label: '扇面单侧最大偏角', min: 0.05, max: 0.8, step: 0.01, unit: 'rad' },
        { path: 'spread.bulletRadius', label: '散弹碰撞半径', min: 1, max: 8, step: 1, unit: 'px' },
        { path: 'spread.speedMul', label: '散弹速度倍率', min: 0.6, max: 2, step: 0.02, unit: '×' }
      ]
    },
    {
      title: 'I 技能：能量护盾',
      open: false,
      items: [
        { path: 'shield.frames', label: '护盾持续帧数（60帧=1秒）', min: 30, max: 900, step: 10, unit: '帧' },
        { path: 'shield.perStage', label: '每关可用次数', min: 1, max: 3, step: 1, unit: '次' }
      ]
    },
    {
      title: 'K 技能：斩击',
      open: false,
      items: [
        { path: 'slash.cooldownFrames', label: '斩击冷却（180帧=3秒）', min: 4, max: 360, step: 1, unit: '帧' },
        { path: 'slash.radius', label: '斩击圆形半径', min: 30, max: 200, step: 2, unit: 'px' },
        { path: 'slash.trailArc', label: '圆形弧光拖尾角度', min: 0.3, max: 3.14, step: 0.05, unit: 'rad' },
        { path: 'slash.damage', label: '对敌机伤害', min: 0, max: 5, step: 1, unit: '点' },
        { path: 'slash.visualFrames', label: '圆形弧光持续帧数', min: 4, max: 60, step: 1, unit: '帧' }
      ]
    },
    {
      title: 'O 动作：吃饭',
      open: false,
      items: [
        { path: 'eat.spreadChargeGain', label: '每次吃饭获得散弹充能', min: 0, max: 10, step: 1, unit: '发' },
        { path: 'eat.durationFrames', label: '表演时长（锁定移动）', min: 1, max: 180, step: 1, unit: '帧' },
        { path: 'eat.cooldownFrames', label: '吃饭冷却', min: 60, max: 900, step: 10, unit: '帧' }
      ]
    },
    {
      title: '编队与入场',
      open: false,
      items: [
        { path: 'formation.swayAmplitude', label: '编队摆动幅度', min: 0, max: 40, step: 1, unit: 'px' },
        { path: 'formation.swaySpeed', label: '编队摆动速度', min: 0, max: 3, step: 0.05, unit: 'rad/s' },
        { path: 'formation.bobAmplitude', label: '编队浮动幅度', min: 0, max: 8, step: 0.5, unit: 'px' },
        { path: 'formation.bobSpeed', label: '编队浮动速度', min: 0, max: 6, step: 0.1, unit: 'rad/s' },
        { path: 'entry.introFrames', label: '开场横幅停顿', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'entry.startDelayFrames', label: '入场前延迟', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'entry.intervalFrames', label: '相邻入场间隔', min: 2, max: 40, step: 1, unit: '帧' },
        { path: 'entry.rowGapFrames', label: '排与排额外间隔', min: 0, max: 60, step: 2, unit: '帧' },
        { path: 'entry.durationFrames', label: '单架入场时长', min: 20, max: 200, step: 2, unit: '帧' }
      ]
    },
    {
      title: '救援与编队',
      open: false,
      items: [
        { path: 'dual.gap', label: '编队相邻横向间距', min: 10, max: 50, step: 1, unit: 'px' },
        { path: 'dual.maxBulletsMul', label: '双机同屏子弹上限倍率', min: 1, max: 4, step: 1, unit: '×' },
        { path: 'rescue.descendSpeed', label: '救援机下降速度', min: 60, max: 600, step: 10, unit: 'px/s' },
        { path: 'rescue.trackSpeed', label: '救援机追踪速度', min: 60, max: 600, step: 10, unit: 'px/s' },
        { path: 'rescue.dockRadius', label: '对接判定半径', min: 4, max: 50, step: 1, unit: 'px' },
        { path: 'rescue.scoreBonus', label: '解救奖励分', min: 0, max: 5000, step: 50, unit: '分' },
        { path: 'rescue.extraWingBonus', label: '编队满员再救援奖励', min: 0, max: 5000, step: 50, unit: '分' }
      ]
    },
    {
      title: '俯冲与逐波难度',
      open: true,
      items: [
        { path: 'dive.graceFrames', label: '入场后俯冲缓冲', min: 0, max: 180, step: 2, unit: '帧' },
        { path: 'dive.intervalFrames', label: '第 1 波俯冲间隔', min: 30, max: 400, step: 5, unit: '帧' },
        { path: 'dive.intervalDecayPerWave', label: '每波间隔缩短', min: 0, max: 30, step: 1, unit: '帧' },
        { path: 'dive.intervalMinFrames', label: '俯冲间隔下限', min: 20, max: 200, step: 2, unit: '帧' },
        { path: 'dive.maxConcurrentBase', label: '第 1 波同时俯冲', min: 1, max: 5, step: 1, unit: '架' },
        { path: 'dive.maxConcurrentMax', label: '同时俯冲上限', min: 1, max: 5, step: 1, unit: '架' },
        { path: 'dive.extraConcurrentEveryWaves', label: '每 N 波增加 1 架', min: 1, max: 6, step: 1, unit: '波' },
        { path: 'dive.speedPerWave', label: '每波敌人加速比例', min: 0, max: 0.2, step: 0.005, unit: '' },
        { path: 'dive.speedMaxMul', label: '敌人速度倍率上限', min: 1, max: 3, step: 0.05, unit: '×' },
        { path: 'dive.zakoAttackFrames', label: 'Zako 俯冲时长', min: 40, max: 260, step: 2, unit: '帧' },
        { path: 'dive.goeiAttackFrames', label: 'Goei 俯冲时长', min: 40, max: 300, step: 2, unit: '帧' },
        { path: 'dive.glmAttackFrames', label: '嘎啦嘛俯冲时长', min: 40, max: 240, step: 2, unit: '帧' },
        { path: 'dive.bossAttackFrames', label: '首领型俯冲时长', min: 40, max: 300, step: 2, unit: '帧' },
        { path: 'dive.returnFrames', label: '顶部归队时长', min: 20, max: 180, step: 2, unit: '帧' },
        { path: 'dive.goeiFlutterAmpX', label: 'Goei 左右扑腾幅度', min: 0, max: 80, step: 2, unit: 'px' },
        { path: 'dive.goeiFlutterAmpY', label: 'Goei 上下扑腾幅度', min: 0, max: 40, step: 1, unit: 'px' },
        { path: 'dive.goeiFlutterCycles', label: 'Goei 扑腾周期数', min: 0, max: 6, step: 0.2, unit: '次' }
      ]
    },
    {
      title: '俯冲曲线控制点（弯度）',
      open: false,
      items: [
        { path: 'dive.zakoOutBend', label: 'Zako 外甩', min: 0, max: 180, step: 2, unit: 'px' },
        { path: 'dive.zakoInBend', label: 'Zako 内切', min: 0, max: 200, step: 2, unit: 'px' },
        { path: 'dive.goeiOutBend', label: 'Goei 外甩', min: 0, max: 180, step: 2, unit: 'px' },
        { path: 'dive.goeiInBend', label: 'Goei 内切', min: 0, max: 200, step: 2, unit: 'px' },
        { path: 'dive.glmOutBend', label: '嘎啦嘛外甩', min: 0, max: 180, step: 2, unit: 'px' },
        { path: 'dive.glmInBend', label: '嘎啦嘛内切', min: 0, max: 200, step: 2, unit: 'px' },
        { path: 'dive.bossOutBend', label: '首领 外甩', min: 0, max: 180, step: 2, unit: 'px' },
        { path: 'dive.bossInBend', label: '首领 内切', min: 0, max: 200, step: 2, unit: 'px' }
      ]
    },
    {
      title: 'Zako 回旋（后期）',
      open: false,
      items: [
        { path: 'dive.zakoLoopStartWave', label: '开始出现回旋的波次', min: 1, max: 20, step: 1, unit: '波' },
        { path: 'dive.zakoLoopEveryWaves', label: '每 N 波增加 1 圈', min: 1, max: 8, step: 1, unit: '波' },
        { path: 'dive.zakoMaxLoops', label: '最大回旋圈数', min: 1, max: 6, step: 1, unit: '圈' },
        { path: 'dive.zakoLoopFrames', label: '回旋一圈基准帧数', min: 20, max: 140, step: 2, unit: '帧' },
        { path: 'dive.zakoLoopRadiusX', label: '回旋椭圆 X 半径', min: 20, max: 110, step: 2, unit: 'px' },
        { path: 'dive.zakoLoopRadiusY', label: '回旋椭圆 Y 半径', min: 20, max: 80, step: 2, unit: 'px' },
        { path: 'dive.zakoOrbitCenterY', label: '回旋中心 Y', min: 380, max: 600, step: 2, unit: 'px' },
        { path: 'dive.zakoOrbitEntryAngle', label: '进入回旋的角度偏移', min: 0, max: 1.2, step: 0.05, unit: 'rad' },
        { path: 'dive.zakoPeelFrames', label: '侧弯脱离→回旋入口', min: 20, max: 140, step: 2, unit: '帧' },
        { path: 'dive.zakoFinalFrames', label: '回旋结束→俯冲穿底', min: 16, max: 100, step: 2, unit: '帧' }
      ]
    },
    {
      title: 'Goei 追踪 / Boss 后空翻与僚机',
      open: false,
      items: [
        { path: 'dive.goeiTrackSpeed', label: 'Goei 水平修正速度', min: 0, max: 4, step: 0.05, unit: 'px/帧' },
        { path: 'dive.bossFlipFrames', label: 'Boss 后空翻脱离时长', min: 12, max: 90, step: 2, unit: '帧' },
        { path: 'dive.bossFlipOut', label: '后空翻横向翻出距离', min: 0, max: 80, step: 2, unit: 'px' },
        { path: 'dive.bossFlipUp', label: '后空翻上抛高度', min: 0, max: 80, step: 2, unit: 'px' },
        { path: 'dive.bossFlipDrop', label: '后空翻结束下落偏移', min: 0, max: 120, step: 2, unit: 'px' },
        { path: 'dive.bossEscortChanceBase', label: 'Boss 带僚机基础概率', min: 0, max: 1, step: 0.05, unit: '' },
        { path: 'dive.bossEscortChancePerWave', label: '每波僚机概率增量', min: 0, max: 0.2, step: 0.01, unit: '' },
        { path: 'dive.bossEscortChanceMax', label: 'Boss 带僚机概率上限', min: 0, max: 1, step: 0.05, unit: '' },
        { path: 'dive.bossEscortTwoChance', label: '带 2 架僚机的概率', min: 0, max: 1, step: 0.05, unit: '' },
        { path: 'dive.bossEscortGapX', label: '僚机横向护卫距离', min: 10, max: 60, step: 1, unit: 'px' },
        { path: 'dive.bossEscortGapY', label: '僚机纵向护卫偏移', min: -10, max: 40, step: 1, unit: 'px' }
      ]
    },
    {
      title: '捕捉光束与俘虏',
      open: false,
      items: [
        { path: 'capture.firstDelayFrames', label: '入场后首次光束延迟', min: 0, max: 1200, step: 10, unit: '帧' },
        { path: 'capture.cooldownFrames', label: '两次光束尝试间隔', min: 60, max: 2400, step: 20, unit: '帧' },
        { path: 'capture.hoverY', label: '光束悬停高度 Y', min: 380, max: 560, step: 2, unit: 'px' },
        { path: 'capture.sideInsetX', label: '悬停点距边缘 X', min: 40, max: 160, step: 2, unit: 'px' },
        { path: 'capture.dashEdgeX', label: '侧冲边缘 X', min: 20, max: 120, step: 2, unit: 'px' },
        { path: 'capture.dashEdgeY', label: '侧冲边缘 Y', min: 180, max: 460, step: 4, unit: 'px' },
        { path: 'capture.dashFrames', label: '侧冲帧数', min: 10, max: 90, step: 2, unit: '帧' },
        { path: 'capture.loopFrames', label: '绕弯帧数', min: 10, max: 140, step: 2, unit: '帧' },
        { path: 'capture.loopOut', label: '绕弯外甩量', min: 0, max: 100, step: 2, unit: 'px' },
        { path: 'capture.loopDown', label: '绕弯下探量', min: 0, max: 120, step: 2, unit: 'px' },
        { path: 'capture.loopIn', label: '绕弯内收量', min: 0, max: 120, step: 2, unit: 'px' },
        { path: 'capture.loopBack', label: '绕弯回折量', min: 0, max: 100, step: 2, unit: 'px' },
        { path: 'capture.beamFrames', label: '光束持续帧数', min: 40, max: 420, step: 5, unit: '帧' },
        { path: 'capture.beamWarmupFrames', label: '光束展开帧数', min: 0, max: 60, step: 1, unit: '帧' },
        { path: 'capture.beamTopHalf', label: '光束顶端半宽', min: 4, max: 40, step: 1, unit: 'px' },
        { path: 'capture.beamSpread', label: '光束向下张开斜率', min: 0.2, max: 1.6, step: 0.02, unit: '半宽/px' },
        { path: 'capture.pullFrames', label: '牵引旋转帧数', min: 10, max: 150, step: 2, unit: '帧' },
        { path: 'capture.dropFrames', label: '光束后下坠帧数', min: 10, max: 120, step: 2, unit: '帧' },
        { path: 'capture.freedInvincibleFrames', label: '挣脱后的短暂无敌', min: 0, max: 240, step: 5, unit: '帧' }
      ]
    },
    {
      title: '敌方子弹',
      open: false,
      items: [
        { path: 'enemyFire.firstDelayFrames', label: '俯冲后首次开火延迟', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'enemyFire.intervalFrames', label: '开火间隔', min: 10, max: 180, step: 2, unit: '帧' },
        { path: 'enemyFire.intervalJitterFrames', label: '开火间隔随机浮动', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'enemyFire.bulletSpeed', label: '敌弹基础速度', min: 40, max: 400, step: 5, unit: 'px/s' },
        { path: 'enemyFire.bulletSpeedPerWave', label: '每波敌弹加速', min: 0, max: 20, step: 1, unit: 'px/s' },
        { path: 'enemyFire.bulletSpeedMax', label: '敌弹速度上限', min: 100, max: 600, step: 10, unit: 'px/s' },
        { path: 'enemyFire.aimJitter', label: '瞄准角随机偏差', min: 0, max: 0.5, step: 0.01, unit: 'rad' },
        { path: 'enemyFire.bulletRadius', label: '敌弹碰撞半径', min: 1, max: 8, step: 1, unit: 'px' }
      ]
    },
    {
      title: '敌机耐久与分值',
      open: false,
      items: (function () {
        const arr = [];
        const names = { kimi: '吹笛女', qianwen: '大小姐', maomao: '猫猫', glok: '小恶魔', glm: '嘎啦嘛', claude: '克劳德', gpt: '龙娘', captured: '被俘叛变机' };
        const ids = ['kimi', 'qianwen', 'maomao', 'glok', 'glm', 'claude', 'gpt', 'captured'];
        ids.forEach(function (id) {
          arr.push({ path: 'enemies.stats.' + id + '.hp', label: names[id] + ' 耐久（命）', min: 1, max: id === 'glok' ? 120 : 6, step: 1, unit: '发' });
        });
        ids.forEach(function (id) {
          arr.push({ path: 'enemies.stats.' + id + '.score', label: names[id] + ' 击落分值', min: 0, max: id === 'glok' ? 20000 : 1000, step: 10, unit: '分' });
        });
        return arr;
      })()
    },
    {
      title: '嘎啦嘛闪动分裂',
      open: false,
      items: [
        { path: 'splitter.waveStart', label: '开始出现分裂的波次', min: 1, max: 20, step: 1, unit: '波' },
        { path: 'splitter.chancePerWave', label: '每波触发闪动候选的概率', min: 0, max: 1, step: 0.05, unit: '' },
        { path: 'splitter.goeiChance', label: '候选为蝴蝶的概率', min: 0, max: 1, step: 0.05, unit: '' },
        { path: 'splitter.perWaveBase', label: '触发时当关最少候选数', min: 1, max: 5, step: 1, unit: '架' },
        { path: 'splitter.perWaveEveryWaves', label: '每 N 关再 +1 候选', min: 1, max: 8, step: 1, unit: '关' },
        { path: 'splitter.maxPerWave', label: '每关候选上限', min: 1, max: 5, step: 1, unit: '架' },
        { path: 'splitter.prepFrames', label: '闪光准备（强制分裂前）', min: 6, max: 180, step: 2, unit: '帧' },
        { path: 'splitter.prepJitterFrames', label: '候选错峰随机帧数', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'splitter.speedMul', label: '三机小编队加速倍率', min: 0.5, max: 2.5, step: 0.05, unit: '×' },
        { path: 'splitter.wingGapX', label: '分裂僚机横向间隔', min: 6, max: 50, step: 1, unit: 'px' },
        { path: 'splitter.wingGapY', label: '分裂僚机纵向偏移', min: 0, max: 40, step: 1, unit: 'px' }
      ]
    },
    {
      title: '奖励关',
      open: false,
      items: [
        { path: 'bonus.everyWaves', label: '每 N 关触发一次奖励关', min: 1, max: 12, step: 1, unit: '关' },
        { path: 'bonus.introFrames', label: '奖励关开场停顿', min: 0, max: 200, step: 5, unit: '帧' },
        { path: 'bonus.spawnBaseFrames', label: '首组出场延迟', min: 0, max: 120, step: 2, unit: '帧' },
        { path: 'bonus.shipSpacingFrames', label: '同组相邻两架间隔', min: 1, max: 20, step: 1, unit: '帧' },
        { path: 'bonus.groupGapFrames', label: '相邻两组出发间隔', min: 0, max: 200, step: 5, unit: '帧' },
        { path: 'bonus.clearDelayFrames', label: '奖励关结算横幅停留', min: 10, max: 200, step: 5, unit: '帧' },
        { path: 'bonus.speedMul', label: '飞掠图案速度倍率', min: 0.4, max: 2, step: 0.05, unit: '×' },
        { path: 'bonus.speedPerTier', label: '每次奖励关速度增量', min: 0, max: 0.4, step: 0.01, unit: '×' },
        { path: 'bonus.speedMaxMul', label: '奖励关速度最高倍率', min: 1, max: 3, step: 0.05, unit: '×' },
        { path: 'bonus.extraGroupsPerTier', label: '每次奖励关增加组数', min: 0, max: 3, step: 1, unit: '组' },
        { path: 'bonus.maxExtraGroups', label: '额外飞掠组上限', min: 0, max: 12, step: 1, unit: '组' },
        { path: 'bonus.perfectBonus', label: '全歼额外奖励', min: 0, max: 10000, step: 100, unit: '分' }
      ]
    },
    {
      title: '最终关与通关结局',
      open: false,
      items: [
        { path: 'final.wave', label: '最终关所在波次', min: 4, max: 99, step: 1, unit: '关', note: '重开生效' },
        { path: 'final.totalEnemies', label: '最终关敌军总数', min: 16, max: 300, step: 4, unit: '架', note: '重开生效' },
        { path: 'final.entryIntervalFrames', label: '最终关入场间隔', min: 1, max: 20, step: 1, unit: '帧' },
        { path: 'final.rowGapFrames', label: '最终关排间隔', min: 0, max: 20, step: 1, unit: '帧' },
        { path: 'final.reinforcementStartDelayFrames', label: '增援开始延迟', min: 0, max: 300, step: 5, unit: '帧' },
        { path: 'final.reinforcementIntervalFrames', label: '增援补进间隔', min: 1, max: 60, step: 1, unit: '帧' },
        { path: 'ending.clearDelayFrames', label: '最终关清场到结局停顿', min: 30, max: 600, step: 10, unit: '帧' },
        { path: 'ending.recordsMax', label: '通关档案最多记录条数', min: 1, max: 50, step: 1, unit: '条' }
      ]
    },
    {
      title: '背景特效与画面两侧',
      open: false,
      items: [
        { path: 'backgroundFx.auroraAlpha', label: '极光带强度', min: 0, max: 0.4, step: 0.01, unit: '' },
        { path: 'backgroundFx.scanlineAlpha', label: '纵向扫光强度', min: 0, max: 0.3, step: 0.005, unit: '' },
        { path: 'backgroundFx.meteorMinFrames', label: '背景流星最小间隔', min: 10, max: 400, step: 5, unit: '帧' },
        { path: 'backgroundFx.meteorMaxFrames', label: '背景流星最大间隔', min: 10, max: 600, step: 5, unit: '帧' },
        { path: 'sideFx.enabled', label: '两侧动态特效开关（1开/0关）', min: 0, max: 1, step: 1, unit: '' },
        { path: 'sideFx.glowAlpha', label: '两侧光晕强度', min: 0, max: 1.2, step: 0.05, unit: '' }
      ]
    },
    {
      title: '波次与界面节奏',
      open: false,
      items: [
        { path: 'waves.clearDelayFrames', label: '清场到下一波的间隔', min: 10, max: 300, step: 2, unit: '帧' },
        { path: 'waves.clearBonusBase', label: '清场奖励基础值', min: 0, max: 2000, step: 50, unit: '分' },
        { path: 'waves.clearBonusPerWave', label: '每波清场奖励增量', min: 0, max: 1000, step: 50, unit: '分' },
        { path: 'waves.bannerFrames', label: '波次横幅停留', min: 0, max: 200, step: 2, unit: '帧' },
        { path: 'ui.gameOverDelayFrames', label: '最后坠毁到结算停顿', min: 0, max: 240, step: 4, unit: '帧' }
      ]
    },
    {
      title: '音频',
      open: false,
      items: [
        { path: 'audio.masterVolume', label: '主音量', min: 0, max: 1, step: 0.05, unit: '' }
      ]
    }
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makePayload() {
    return {
      name: 'damifish-config',
      game: '大蜜鱼',
      version: DMY.VERSION,
      exportedAt: new Date().toISOString(),
      config: clone(DMY.Config)
    };
  }

  const Debug = {
    inited: false,
    game: null,
    audio: null,
    panel: null,
    fab: null,
    controls: [],
    statusEl: null,
    exportText: null,
    exportTextWrap: null,
    open: true,
    timer: null,
    lastMessage: '',

    init(opts) {
      if (this.inited) return;
      this.inited = true;
      this.game = opts.game;
      this.audio = opts.audio;
      this.panel = document.getElementById('debug-panel');
      this.fab = document.getElementById('debug-fab');
      if (!this.panel) return;

      this._render();
      this._bindHeader();
      this._bindControls();
      this._setupLayout();
      this.open = true;
      this._applyOpen(true);
      this._tick();
      this.timer = setInterval(this._tick.bind(this), 400);
    },

    _render() {
      const panel = this.panel;
      let html = '';
      html += '<div class="dbg-head">';
      html += '  <div><div class="dbg-title">调参面板</div><div class="dbg-sub">?debug=1 · 实时生效 · 帧 = 1/60 秒</div></div>';
      html += '  <button type="button" class="dbg-close" data-action="close" title="收起面板">×</button>';
      html += '</div>';
      html += '<div class="dbg-status" id="dbg-status">读取运行状态…</div>';
      html += '<div class="dbg-actions">';
      html += '  <button type="button" data-action="nextWave">下一波</button>';
      html += '  <button type="button" data-action="clearEnemies">清空敌机</button>';
      html += '  <button type="button" data-action="addLife">+1 命</button>';
      html += '  <button type="button" data-action="fillSkill">充满技能</button>';
      html += '  <button type="button" data-action="toggleInvincible" id="dbg-inv-btn">无敌：关</button>';
      html += '  <button type="button" data-action="restart">立即重开</button>';
      html += '  <button type="button" data-action="title">回到标题</button>';
      html += '  <button type="button" data-action="startCapture">Boss 光束</button>';
      html += '  <button type="button" data-action="startBonus">奖励关</button>';
      html += '  <button type="button" data-action="toggleDual">编队</button>';
      html += '  <button type="button" data-action="triggerSplit">触发分裂</button>';
      html += '</div>';
      html += '<div class="dbg-note">快捷按钮只影响当前运行；参数改动即时写入 Config。带“下次生效/重开生效”的参数需新开一局。<br>「Boss 光束」让编队中的 Boss 立刻走捕捉轨迹；「奖励关」立刻进入飞掠奖励关；「编队」按 单机 → 双机 → 三机 → 单机 循环；「触发分裂」让一只蜜蜂/蝴蝶立刻分裂成 3 架嘎啦嘛。</div>';

      GROUPS.forEach(function (group) {
        html += '<details class="dbg-group"' + (group.open ? ' open' : '') + '>';
        html += '<summary>' + group.title + '<span class="dbg-count">' + group.items.length + '</span></summary>';
        html += '<div class="dbg-rows">';
        group.items.forEach(function (item) {
          const value = U.getPath(DMY.Config, item.path);
          const id = 'dbg-' + item.path.replace(/\./g, '-');
          html += '<div class="dbg-row" data-row="' + item.path + '">';
          html += '  <label class="dbg-name" for="' + id + '">' + item.label + (item.note ? '<em>' + item.note + '</em>' : '') + '</label>';
          html += '  <div class="dbg-ctl">';
          html += '    <input type="range" id="' + id + '" data-path="' + item.path + '" data-role="range" min="' + item.min + '" max="' + item.max + '" step="' + item.step + '" value="' + value + '">';
          html += '    <input type="number" data-path="' + item.path + '" data-role="num" min="' + item.min + '" max="' + item.max + '" step="' + item.step + '" value="' + value + '" inputmode="decimal">';
          html += '    <span class="dbg-unit">' + (item.unit || '') + '</span>';
          html += '  </div>';
          html += '</div>';
        });
        html += '</div></details>';
      });

      html += '<div class="dbg-export">';
      html += '  <div class="dbg-export-title">导出当前配置</div>';
      html += '  <div class="dbg-export-btns">';
      html += '    <button type="button" data-action="download" class="dbg-primary">下载 JSON</button>';
      html += '    <button type="button" data-action="copy">复制 JSON</button>';
      html += '    <button type="button" data-action="reset">恢复默认</button>';
      html += '  </div>';
      html += '  <div class="dbg-export-status" id="dbg-export-status">导出的 JSON 包含 canvas / player / skill / spread / shield / slash / eat / dual / formation / entry / dive / capture / rescue / splitter / final / ending / bonus / backgroundFx / sideFx / enemyFire / waves / enemies / ui / secret / audio 等当前全部配置。</div>';
      html += '  <div class="dbg-export-text" id="dbg-export-text-wrap" hidden><textarea id="dbg-export-text" readonly spellcheck="false"></textarea></div>';
      html += '</div>';

      panel.innerHTML = html;

      this.statusEl = panel.querySelector('#dbg-status');
      this.exportStatus = panel.querySelector('#dbg-export-status');
      this.exportText = panel.querySelector('#dbg-export-text');
      this.exportTextWrap = panel.querySelector('#dbg-export-text-wrap');
      this.invBtn = panel.querySelector('#dbg-inv-btn');
    },

    _bindHeader() {
      const self = this;
      this.panel.addEventListener('click', function (e) {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-action');
        if (action === 'close') {
          self._applyOpen(false);
          return;
        }
        btn.blur();
        self._handleAction(action, btn);
      });
      if (this.fab) {
        this.fab.addEventListener('click', function () {
          self._applyOpen(true);
          this.blur();
        });
      }
    },

    _applyOpen(open) {
      this.open = open;
      this.panel.hidden = !open;
      if (this.fab) this.fab.hidden = open;
      if (open) document.body.classList.add('debug-mode');
      else document.body.classList.remove('debug-mode');
      if (typeof DMY.relayout === 'function') DMY.relayout();
    },

    _setupLayout() {
      /* 初始插入面板时重新适配一次画布 */
      if (typeof DMY.relayout === 'function') {
        setTimeout(function () { DMY.relayout(); }, 0);
      }
    },

    setStatus(msg) {
      this.lastMessage = msg;
      if (this.exportStatus) this.exportStatus.textContent = msg;
    },

    _handleAction(action, btn) {
      const game = this.game;
      const audio = this.audio;
      if (action === 'nextWave') {
        this.setStatus(game.debugNextWave() ? '已跳到下一波（保留当前分数 / 命数）。' : '当前无法跳到下一波（仅在进行中可跳；最终关/结局中不可跳过）。');
      } else if (action === 'clearEnemies') {
        this.setStatus(game.debugClearEnemies() ? '已清空敌机与敌弹，本波自动结算。' : '当前无法清场（不在游戏中或已在清场）。');
      } else if (action === 'addLife') {
        this.setStatus(game.debugAddLife() ? '命数 +1（分数奖命与调试加命均不设上限）。' : '当前无法加命（需在游戏中且尚有命数）。');
      } else if (action === 'fillSkill') {
        this.setStatus(game.debugFillSkill() ? '蜜糖风暴能量与散弹充能已充满，按 U / L 释放。' : '仅在进行中 / 暂停时可充能。');
      } else if (action === 'toggleInvincible') {
        game.debugInvincible = !game.debugInvincible;
        if (btn) {
          btn.textContent = '无敌：' + (game.debugInvincible ? '开' : '关');
          btn.classList.toggle('on', game.debugInvincible);
        }
        if (game.debugInvincible) {
          this.setStatus('已开启无敌：玩家不会受到敌弹 / 撞机 / 捕捉光束影响（仍可正常开火）。');
        } else {
          this.setStatus('已关闭无敌。');
        }
      } else if (action === 'restart') {
      game.startRun({ hardcore: game.hardcore });
        this.setStatus('已立即重开一局，所有旧状态已清空。');
      } else if (action === 'title') {
        game.goTitle();
        this.setStatus('已返回标题页。');
      } else if (action === 'startCapture') {
        this.setStatus(game.debugStartCapture()
          ? '已让编队中的 Boss 开始捕捉轨迹：侧冲 → 绕弯 → 底部悬停 → 喇叭口光束。'
          : '当前没有可立刻捕捉的 Boss（需在 Boss 关卡且 Boss 位于编队中，且自机未被牵引）。');
      } else if (action === 'startBonus') {
        this.setStatus(game.debugStartBonus()
          ? '已进入奖励关；击落或放走全部飞掠模型并结算后自动进入下一关。'
          : '当前无法进入奖励关（需在游戏进行中且不在奖励关内）。');
      } else if (action === 'toggleDual') {
        if (game.debugToggleDual()) {
          this.setStatus(game.player.triple
            ? '已切换为三机：三股弹幕、三份斩击/散弹/吃饭表现，光束免疫并弹出「三鱼一体」。'
            : game.player.dual
              ? '已切换为双机：两股弹幕同时射击、同屏子弹上限翻倍，受弹面积为双机合计。'
              : '已解除编队状态，回到单机。');
        } else {
          this.setStatus('当前无法切换编队（需自机存活且未被光束牵引）。');
        }
      } else if (action === 'triggerSplit') {
        this.setStatus(game.debugTriggerSplit()
          ? '已触发 嘎啦嘛分裂：闪动机退场，3 架嘎啦嘛小编队快速俯冲并预留归队槽位。'
          : '当前没有可分裂的编队敌机。');
      } else if (action === 'download') {
        this._download();
      } else if (action === 'copy') {
        this._copy();
      } else if (action === 'reset') {
        this._resetDefaults();
      }
      if (audio) audio.applyGain();
    },

    _bindControls() {
      const self = this;
      const panel = this.panel;
      const nodes = panel.querySelectorAll('input[data-path]');
      this.controls = [];
      nodes.forEach(function (input) {
        const path = input.getAttribute('data-path');
        const role = input.getAttribute('data-role');
        const row = input.closest('.dbg-row');
        const range = row.querySelector('input[data-role="range"]');
        const num = row.querySelector('input[data-role="num"]');
        const item = self._findItem(path);
        if (!item) return;
        if (role === 'range') {
          input.addEventListener('input', function () {
            self._applyValue(item, input.value);
            num.value = String(U.getPath(DMY.Config, path));
          });
          /* 鼠标拖完滑块后释放焦点，方便立刻用键盘继续游戏；键盘微调不受影响 */
          input.addEventListener('pointerup', function () {
            input.blur();
          });
        } else {
          input.addEventListener('input', function () {
            if (input.value === '' || input.value === '-' || input.value === '.') return;
            const n = Number(input.value);
            if (!Number.isFinite(n)) return;
            self._applyValue(item, input.value);
            range.value = String(U.getPath(DMY.Config, path));
          });
          input.addEventListener('change', function () {
            num.value = String(U.getPath(DMY.Config, path));
            range.value = String(U.getPath(DMY.Config, path));
          });
          input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') input.blur();
          });
        }
      });
      /* 保存引用以便重置/同步 */
      GROUPS.forEach(function (group) {
        group.items.forEach(function (item) {
          const row = panel.querySelector('.dbg-row[data-row="' + item.path + '"]');
          if (!row) return;
          self.controls.push({
            item: item,
            row: row,
            range: row.querySelector('input[data-role="range"]'),
            num: row.querySelector('input[data-role="num"]')
          });
        });
      });
    },

    _findItem(path) {
      for (let gi = 0; gi < GROUPS.length; gi++) {
        const items = GROUPS[gi].items;
        for (let i = 0; i < items.length; i++) {
          if (items[i].path === path) return items[i];
        }
      }
      return null;
    },

    _applyValue(item, raw) {
      let n = Number(raw);
      if (!Number.isFinite(n)) return;
      n = U.clamp(n, item.min, item.max);
      n = item.step >= 1 ? Math.round(n) : Math.round(n * 100000) / 100000;
      U.setPath(DMY.Config, item.path, n);
      if (item.path === 'audio.masterVolume' && this.audio) this.audio.applyGain();
    },

    _syncControls() {
      const self = this;
      this.controls.forEach(function (c) {
        const value = U.getPath(DMY.Config, c.item.path);
        if (c.range) c.range.value = String(value);
        if (c.num) c.num.value = String(value);
      });
    },

    _resetDefaults() {
      const target = DMY.Config;
      const defaults = clone(DMY.DefaultConfig);
      Object.keys(target).forEach(function (k) { delete target[k]; });
      Object.keys(defaults).forEach(function (k) { target[k] = defaults[k]; });
      if (this.audio) this.audio.applyGain();
      this._syncControls();
      this.exportTextWrap.hidden = true;
      this.setStatus('已恢复默认配置并同步到所有控件与当前游戏。');
    },

    _download() {
      const text = JSON.stringify(makePayload(), null, 2);
      try {
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
        a.href = url;
        a.download = 'damifish-config-' + stamp + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
        this.exportTextWrap.hidden = true;
        this.setStatus('已下载当前配置 JSON（' + a.download + '）。');
      } catch (err) {
        this._showText(text, '下载失败，已展开 JSON 文本，请手动复制。');
      }
    },

    _copy() {
      const self = this;
      const text = JSON.stringify(makePayload(), null, 2);
      let done = false;
      function fallback() {
        if (done) return;
        done = true;
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        if (ok) {
          self.exportTextWrap.hidden = true;
          self.setStatus('已复制当前配置 JSON 到剪贴板。');
        } else {
          self._showText(text, '剪贴板不可用，已展开 JSON 文本；请全选复制。');
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          if (done) return;
          done = true;
          self.exportTextWrap.hidden = true;
          self.setStatus('已复制当前配置 JSON 到剪贴板。');
        }).catch(function () {
          fallback();
        });
      } else {
        fallback();
      }
    },

    _showText(text, status) {
      this.exportTextWrap.hidden = false;
      this.exportText.value = text;
      this.setStatus(status);
      this.exportText.focus();
      this.exportText.select();
      this.exportText.scrollIntoView({ block: 'nearest' });
    },

    _tick() {
      if (!this.statusEl) return;
      const game = this.game;
      const loop = DMY.loop;
      const fps = loop && typeof loop.fps === 'number' ? loop.fps.toFixed(1) : '--';
      let extra = '';
      if (game) {
        extra = (game.isBonus ? ' ★奖励关' : '') + (game.player.triple ? ' · 三机' : (game.player.dual ? ' · 双机' : '')) +
          ' · 敌 ' + game.enemies.activeCount +
          ' · 我弹 ' + (game.playerBullets.activeCount + game.spreadBullets.activeCount) +
          ' · 敌弹 ' + game.enemyBullets.activeCount +
          ' · 粒 ' + game.particles.activeCount;
        if (this.invBtn) {
          this.invBtn.textContent = '无敌：' + (game.debugInvincible ? '开' : '关');
          this.invBtn.classList.toggle('on', !!game.debugInvincible);
        }
      }
      this.statusEl.textContent = '状态 ' + (game ? game.state : '--') + ' · FPS ' + fps + extra;
    }
  };

  DMY.Debug = Debug;
})(window);
