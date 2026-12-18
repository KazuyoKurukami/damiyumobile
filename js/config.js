/* 《大蜜鱼》· 全局配置
 * 所有影响手感与数值的参数集中在此文件；游戏逻辑只读取 DMY.Config。
 * ?debug=1 面板会直接修改本对象，并可从 DMY.DefaultConfig 恢复默认值。
 * 时间类参数默认单位为「帧」（固定 60Hz 更新，1 帧 = 1/60 秒）。
 * 后续阶段新增：dual / capture / rescue / splitter / bonus 以及 dive 的 Zako 回旋、
 * Goei 追踪、Boss 后空翻与僚机参数；这些分组均可在调参面板实时修改并导出。
 */
(function (global) {
  'use strict';
  const DMY = (global.DMY = global.DMY || {});

  DMY.VERSION = '2.1.0';

  DMY.Config = {
    /* ---------- 画布与主循环 ---------- */
    canvas: {
      width: 360,
      height: 640,
      fixedHz: 60,
      maxStepsPerFrame: 5,
      maxFrameDt: 0.1
    },

    /* ---------- 玩家 ---------- */
    player: {
      speed: 190,              // 左右移动速度 px/s
      startX: 180,             // 出生/复活 X
      baseY: 572,              // 固定 Y（1.7.1 上移 10px，避免底部技能窗遮挡尾焰）
      marginX: 22,             // 左右边界留白
      fireCooldownFrames: 9,   // 射速冷却（帧）
      maxBullets: 6,           // 同屏子弹上限
      bulletSpeed: 520,        // 玩家子弹速度 px/s
      bulletRadius: 3,         // 子弹碰撞半径（仅用于碰撞盒外扩）
      hitW: 10,                // 玩家核心 hitbox 宽
      hitH: 14,                // 玩家核心 hitbox 高
      invincibleFrames: 120,   // 受击后的无敌时间（帧）
      respawnDelayFrames: 42,  // 爆炸后重新出现所需时间（帧）
      startingLives: 3,
      respawnClearRadius: 96,  // 受击时清除附近敌弹的半径
      extraLifeFirstScore: 10000, // 首次分数奖命门槛（0 = 关闭分数奖命）
      extraLifeEveryScore: 30000  // 首次后每增加多少分再奖 1 命（0 = 仅首次；奖命不设上限）
    },

    /* ---------- U 键：蜜糖风暴 ---------- */
    skill: {
      radius: 540,             // 冲击波最大半径
      damage: 1,               // 对范围内每架敌机的伤害
      ringFrames: 30,          // 冲击波扩散时间（帧）
      invincibleFrames: 72,    // 释放技能后的无敌帧
      energyRegenPerSecond: 2  // 存活时每秒自动恢复的能量（0 = 关闭自动恢复；1.7.0 由 5 降为 2）
    },

    /* ---------- L 键：散弹 ---------- */
    spread: {
      energyCost: 40,          // 每次散弹消耗的能量
      maxStored: 10,           // 独立散弹能量最多可储存的散弹发数
      energyPerNormalHit: 2,   // 普通子弹每次命中敌机给散弹充能的点数（1.7.3；旧击落 +4 减半，仅普通子弹触发）
      energyRegenPerSecond: 5, // 存活时散弹能量每秒自动回复点数（与蜜糖风暴独立）
      bullets: 5,              // 每架战机一次散射的子弹数量
      halfAngle: 0.34,         // 扇面单侧最大偏角（弧度）
      bulletRadius: 4,         // 散弹碰撞半径（仍会乘到碰撞盒外扩上）
      speedMul: 1.06           // 散弹速度倍率（相对玩家子弹速度）
    },

    /* ---------- K 键：斩击（360° 圆形清弹 + 命中，默认 3 秒 CD） ---------- */
    slash: {
      cooldownFrames: 180,     // 两次斩击之间的冷却（帧，180 帧 = 3 秒）
      radius: 96,              // 以自机为圆心的圆形半径
      trailArc: 1.65,          // 圆形弧光拖尾的张角（弧度）
      damage: 1,               // 对圆内敌机的伤害
      visualFrames: 14         // 圆形弧光持续帧数
    },

    /* ---------- I 键：能量护盾（每关 1 次，默认 5 秒） ---------- */
    shield: {
      frames: 300,             // 护盾持续时间（帧，60 帧 = 1 秒）
      perStage: 1              // 每个普通关卡 / 奖励关可使用次数
    },

    /* ---------- O 键：吃饭（表演 1 秒，散弹充能 +1 发；其余无任何作用） ---------- */
    eat: {
      spreadChargeGain: 1,     // 每次吃饭获得的散弹充能（发；1 发 = spread.energyCost 点能量）
      durationFrames: 60,      // 表演持续帧数（60 帧 = 1 秒），期间不能移动
      cooldownFrames: 300      // 冷却帧数（300 帧 = 5 秒），从按下 O 开始计时
    },

    /* ---------- 编队（单机/双机/三机共用横向间距；最多三机） ---------- */
    dual: {
      gap: 22,                 // 僚机相对主机的水平间距 px
      maxBulletsMul: 2         // 双机同屏子弹上限倍率（按玩家 maxBullets 乘；三机固定为 3 倍）
    },

    /* ---------- 编队 ---------- */
    formation: {
      cols: 8,
      rows: 4,
      colSpacing: 42,
      rowSpacing: 36,
      topY: 106,               // 顶排中心 Y
      centerX: 180,
      swayAmplitude: 14,       // 编队左右摆动幅度 px
      swaySpeed: 0.85,         // 编队摆动角速度 rad/s
      bobAmplitude: 1.5,       // 编队上下浮动幅度 px
      bobSpeed: 2.2            // 编队上下浮动角速度 rad/s
    },

    /* ---------- 入场 ---------- */
    entry: {
      introFrames: 38,         // 波次横幅出现到开始入场的间隔
      startDelayFrames: 6,
      intervalFrames: 10,      // 相邻两架入场间隔
      rowGapFrames: 12,        // 每一排之间的额外间隔
      durationFrames: 78       // 单架入场曲线基准时长（再除以速度倍率）
    },

    /* ---------- 俯冲与逐波难度 ---------- */
    dive: {
      graceFrames: 36,         // 全部入场完毕到第一次俯冲的缓冲
      intervalFrames: 140,     // 第 1 波俯冲调度间隔
      intervalDecayPerWave: 8, // 每波缩短的调度间隔
      intervalMinFrames: 56,   // 调度间隔下限
      maxConcurrentBase: 1,    // 第 1 波同时离队俯冲上限
      maxConcurrentMax: 3,     // 同时俯冲上限封顶
      extraConcurrentEveryWaves: 2, // 每多少波增加 1 个同时俯冲名额
      speedPerWave: 0.045,     // 每波敌人速度加成（比例）
      speedMaxMul: 1.7,        // 敌人速度倍率封顶
      zakoAttackFrames: 122,   // Zako 俯冲攻击段时长
      goeiAttackFrames: 144,   // Goei 飘忽俯冲时长
      glmAttackFrames: 108,    // 嘎啦嘛快速俯冲时长
      bossAttackFrames: 136,   // 首领型俯冲时长
      returnFrames: 64,        // 穿过底部后从顶部归队的时长
      zakoOutBend: 76,         // 俯冲曲线：向外甩出的控制点距离
      zakoInBend: 96,          // 俯冲曲线：向目标切入的控制点距离
      goeiOutBend: 88,
      goeiInBend: 108,
      glmOutBend: 52,
      glmInBend: 70,
      bossOutBend: 96,
      bossInBend: 112,
      goeiFlutterAmpX: 28,     // Goei 俯冲左右扑腾幅度
      goeiFlutterAmpY: 10,     // Goei 俯冲上下扑腾幅度
      goeiFlutterCycles: 2.4,  // Goei 俯冲中扑腾的周期数
      goeiTrackSpeed: 1.25,    // Goei 俯冲中每帧修正追踪目标 X 的最大步长（px/帧）

      /* Zako 后期回旋：从 zakoLoopStartWave 起每 zakoLoopEveryWaves 波 +1 圈 */
      zakoLoopStartWave: 4,
      zakoLoopEveryWaves: 4,
      zakoMaxLoops: 3,
      zakoLoopFrames: 54,      // 绕行一圈的基准帧数
      zakoLoopRadiusX: 64,     // 绕玩家旋转椭圆的 X 半径
      zakoLoopRadiusY: 38,     // 绕玩家旋转椭圆的 Y 半径
      zakoOrbitCenterY: 505,   // 绕行中心 Y（在玩家上方盘旋后再俯冲）
      zakoOrbitEntryAngle: 0.45, // 进入绕行轨道的角度偏移（弧度）
      zakoPeelFrames: 58,      // 侧弯脱离→绕行入口的基准帧数
      zakoFinalFrames: 38,     // 绕行结束→俯冲穿出底部的基准帧数

      /* Boss 后空翻脱离 + 蝴蝶僚机编队 */
      bossFlipFrames: 34,
      bossFlipOut: 34,
      bossFlipUp: 42,
      bossFlipDrop: 58,
      bossEscortChanceBase: 0.55,
      bossEscortChancePerWave: 0.05,
      bossEscortChanceMax: 0.9,
      bossEscortTwoChance: 0.45, // 有两架可用僚机时带 2 架的概率
      bossEscortGapX: 27,
      bossEscortGapY: 4
    },

    /* ---------- Boss 捕捉光束与俘虏 ---------- */
    capture: {
      firstDelayFrames: 300,   // 全部入场后到第一次光束尝试的延迟
      cooldownFrames: 780,     // 两次光束尝试之间的冷却
      hoverY: 486,             // 光束悬停时 Boss 中心 Y
      sideInsetX: 100,         // 悬停点距屏幕左/右边的距离（左=100，右=260）
      dashEdgeX: 54,           // 直冲侧边的 X
      dashEdgeY: 336,          // 直冲侧边的 Y
      dashFrames: 32,          // 直冲阶段帧数
      loopFrames: 64,          // 绕弯阶段帧数
      loopOut: 34,             // 绕弯曲线的外甩控制量
      loopDown: 58,
      loopIn: 52,
      loopBack: 26,
      beamFrames: 180,         // 光束持续帧数（含展开）
      beamWarmupFrames: 12,    // 光束展开帧数；展开完成后才开始判定捕捉
      beamTopHalf: 11,         // 光束在 Boss 下方的半宽
      beamSpread: 0.78,        // 每向下 1px 半宽增加量
      pullFrames: 46,          // 被吸住后旋转拉向 Boss 的帧数
      dropFrames: 44,          // 光束收回/捕获完成后直接下坠的帧数
      freedInvincibleFrames: 90 // 光束阶段击毁 Boss 后，自机挣脱并获得的短暂无敌
    },

    /* ---------- 救援机与合体编队（单机→双机→三机；最高三机） ---------- */
    rescue: {
      descendSpeed: 230,       // 救援机下降到玩家高度的速度 px/s
      trackSpeed: 300,         // 救援机追踪玩家 / 僚机位置的最高水平速度 px/s
      dockRadius: 18,          // 与目标位置小于该距离即完成对接
      scoreBonus: 500,         // 俯冲中击落载俘 Boss、成功解救时立即奖励
      extraWingBonus: 1000     // 已满三机时再次接住救援机的额外奖励
    },

    /* ---------- 嘎啦嘛闪动分裂 ---------- */
    splitter: {
      waveStart: 4,            // 从第 4 关起出现
      chancePerWave: 0.9,     // 每个普通波次触发闪动候选的概率
      goeiChance: 0.25,        // 候选为蝴蝶（少数情况）的概率（需场上有蝴蝶）
      perWaveBase: 2,          // 触发时当关最少候选数量
      perWaveEveryWaves: 2,    // 每 N 关再 +1 个候选
      maxPerWave: 3,           // 每关候选上限
      prepFrames: 36,          // 候选到达编队后到强制分裂的闪光准备帧数
      prepJitterFrames: 12,    // 候选之间错峰的额外随机帧数
      speedMul: 1.25,          // 三机小编队俯冲相对嘎啦嘛基础时长的加速倍率
      wingGapX: 21,            // 三机小编队僚机与长机的水平间隔
      wingGapY: 15,            // 僚机相对长机向下的偏移
      firstDiveBonus: 500,     // 2.0：分裂后第一次俯冲中全灭的额外分数
      bonusFloatColor: '#ff5fd2', // 2.0：与普通击落 +80 飘字区分的颜色
      bonusFloatSize: 12       // 2.0：只比其他击落飘字（9）大一点点
    },

    /* ---------- 敌方子弹 ---------- */
    enemyFire: {
      firstDelayFrames: 20,    // 俯冲开始后首次开火延迟
      intervalFrames: 64,      // 后续开火间隔
      intervalJitterFrames: 26,// 开火间隔随机浮动
      bulletSpeed: 148,        // 敌弹速度 px/s
      bulletSpeedPerWave: 4,   // 每波敌弹速度增量
      bulletSpeedMax: 260,     // 敌弹速度封顶
      bulletRadius: 3,         // 敌弹碰撞半径
      aimJitter: 0.08          // 瞄准角度随机偏差（弧度）
    },
    enemyBulletPool: 256,

    /* ---------- 波次、编队模板与奖励 ---------- */
    waves: {
      clearDelayFrames: 100,   // 清场后进入下一波的间隔
      clearBonusBase: 200,     // 清场基础奖励
      clearBonusPerWave: 100,  // 每波递增的清场奖励
      bannerFrames: 96,        // 波次横幅显示帧数
      /*
       * 8 列 x 4 排，每排 8 个字符，从上到下。
       * K=吹笛女  Q=大小姐  M=猫猫  G=猫猫（2.0 替换原小恶魔）  L=嘎啦嘛  C=克劳德  T=龙娘  .=空位
       */
      templates: [
        {
          name: '侦察编队',
          rows: [
            '...QQ...',
            '..KKKK..',
            '.M.KK.G.',
            'KK.QQ.KK'
          ]
        },
        {
          name: '扇面合围',
          rows: [
            '..LQQL..',
            '.MKKKKG.',
            'KK.QQ.KK',
            '.M.KK.M.'
          ]
        },
        {
          name: '重装护卫',
          rows: [
            '..C..T..',
            '.LKKKKL.',
            'M.K..K.G',
            'KK.QQ.KK'
          ]
        },
        {
          name: '首领亲卫',
          rows: [
            '.C.MM.T.',
            '..LKKL..',
            '.MKKKKG.',
            'KQ.KK.QK'
          ]
        }
      ],
      tokenToEnemy: {
        K: 'kimi',
        Q: 'qianwen',
        M: 'maomao',
        G: 'maomao',
        L: 'glm',
        C: 'claude',
        T: 'gpt'
      }
    },

    /* ---------- 第 30 关最终关：疯狂增援与结局 ---------- */
    final: {
      wave: 30,                // 最终关所在波次
      name: '终局蜂群',
      totalEnemies: 96,        // 本关需要清掉的总敌机数（含初始 32 架；不含分裂额外生成的嘎啦嘛）
      /* 初始 32 架固定包含 4 名 Boss：克劳德 C ×2、龙娘 T ×2；增援池不含 Boss。 */
      entryIntervalFrames: 4,  // 最终关入场更快
      rowGapFrames: 4,
      reinforcementStartDelayFrames: 30, // 初始编队入场完到第一批增援的间隔
      reinforcementIntervalFrames: 7,    // 有空格时补进一架增援的间隔
      initialRows: [
        'CLMMLMMC',
        'KQMMQQKT',
        'MLKQKLKM',
        'MMQKKQMT'
      ],
      reinforcementCycle: [
        'kimi', 'qianwen', 'maomao', 'maomao',
        'glm', 'kimi', 'qianwen', 'maomao',
        'maomao', 'glm', 'kimi', 'qianwen',
        'maomao', 'maomao', 'glm', 'kimi'
      ],
      /* 2.0：30 关后方的小恶魔最终 Boss（高清 108×152、60 血、10000 分） */
      superBoss: {
        x: 180,
        y: 160,                  // 最终 Boss 站在编队后方（屏幕上部中央）
        diveIntervalFrames: 220,
        diveFrames: 24,
        returnFrames: 38,
        diveY: 474,
        fireStartDelayFrames: 48,
        fireIntervalFrames: 44,
        fireIntervalJitterFrames: 12,
        fanCount: 7,
        fanHalfAngle: 1.02,
        bulletSpeedMul: 0.86,
        hardcoreFanBonus: 2,
        hardcoreFireMul: 0.78
      }
    },

    /* ---------- 奖励关（每 4 关清场后触发一次，奖励关结束后进入下一关） ---------- */
    bonus: {
      everyWaves: 4,
      introFrames: 70,
      spawnBaseFrames: 20,
      shipSpacingFrames: 6,    // 同一组内相邻两架出发间隔
      groupGapFrames: 60,      // 相邻两组出发间隔
      clearDelayFrames: 90,    // 奖励关结算横幅停留
      speedMul: 1,             // 飞掠图案整体速度倍率（越大越快，分段时长除以它）
      speedPerTier: 0.08,      // 每次奖励关（每 4 波）增加的速度倍率
      speedMaxMul: 1.6,        // 奖励关速度相对基础值的最高倍率
      extraGroupsPerTier: 1,   // 每次奖励关额外增加的飞掠组数
      maxExtraGroups: 6,       // 额外组数上限（基础 3 组 → 最多 9 组）
      pathModes: [
        'normal',
        'mirrorX',
        'reverse',
        'mirrorXReverse',
        'mirrorY',
        'mirrorXY',
        'reverseMirrorY'
      ],
      perfectBonus: 3000,      // 奖励关本轮全部敌机全歼的额外奖励
      /*
       * 三套程序化飞掠图案：每组 8 架沿同一条分段三次贝塞尔曲线依次滑过。
       * 每段字段：dur 帧数；p 起点；c1/c2 两个控制点；p3 终点（逻辑坐标 360x640）。
       * 位置按顺序连接：后一段的 p 等于前一段的 p3。
       */
      patterns: [
        {
          name: '蝴蝶双环',
          durationFrames: 220,
          segments: [
            { dur: 40, p: [-30, 250], c1: [40, 212], c2: [102, 286], p3: [180, 300] },
            { dur: 60, p: [180, 300], c1: [58, 172], c2: [50, 428], p3: [180, 300] },
            { dur: 60, p: [180, 300], c1: [310, 172], c2: [302, 428], p3: [180, 300] },
            { dur: 60, p: [180, 300], c1: [258, 356], c2: [320, 486], p3: [394, 566] }
          ]
        },
        {
          name: 'S 形糖丝',
          durationFrames: 230,
          segments: [
            { dur: 46, p: [-32, 140], c1: [50, 46], c2: [122, 214], p3: [190, 130] },
            { dur: 46, p: [190, 130], c1: [270, 56], c2: [352, 182], p3: [324, 270] },
            { dur: 48, p: [324, 270], c1: [300, 362], c2: [120, 250], p3: [72, 356] },
            { dur: 44, p: [72, 356], c1: [22, 432], c2: [90, 524], p3: [176, 484] },
            { dur: 46, p: [176, 484], c1: [260, 446], c2: [302, 544], p3: [396, 606] }
          ]
        },
        {
          name: '星环礼花',
          durationFrames: 248,
          segments: [
            { dur: 34, p: [180, -34], c1: [180, 38], c2: [112, 108], p3: [84, 180] },
            { dur: 62, p: [84, 180], c1: [8, 270], c2: [108, 452], p3: [180, 360] },
            { dur: 62, p: [180, 360], c1: [252, 270], c2: [352, 452], p3: [276, 180] },
            { dur: 60, p: [276, 180], c1: [204, 108], c2: [160, 110], p3: [84, 180] },
            { dur: 30, p: [84, 180], c1: [58, 118], c2: [100, 44], p3: [112, -34] }
          ]
        }
      ],
      groups: [
        { pattern: 0, types: ['maomao', 'kimi', 'qianwen', 'maomao', 'kimi', 'maomao', 'maomao', 'qianwen'] },
        { pattern: 1, types: ['kimi', 'maomao', 'qianwen', 'maomao', 'glm', 'kimi', 'maomao', 'qianwen'] },
        { pattern: 2, types: ['glm', 'qianwen', 'maomao', 'kimi', 'maomao', 'kimi', 'qianwen', 'glm'] }
      ]
    },

    /* ---------- 敌机耐久与分值 ---------- */
    enemies: {
      stats: {
        kimi: { hp: 1, score: 50 },
        qianwen: { hp: 1, score: 50 },
        maomao: { hp: 1, score: 80 },
        glok: { hp: 60, score: 10000 }, // 2.0：只在第 30 关后方出现的最终 Boss
        glm: { hp: 1, score: 80 },
        claude: { hp: 2, score: 150 },
        gpt: { hp: 2, score: 150 },
        captured: { hp: 1, score: 200 } // 编队中击落载俘 Boss 后叛变的被俘机
      }
    },

    /* ---------- 画面内 / 画面两侧动态特效 ---------- */
    backgroundFx: {
      auroraAlpha: 0.1,        // 画布内极光带的强度（0 = 关闭极光）
      scanlineAlpha: 0.05,     // 纵向扫光带的强度（0 = 关闭扫光）
      meteorMinFrames: 90,     // 画布内流星最小间隔帧数
      meteorMaxFrames: 230     // 画布内流星最大间隔帧数
    },
    sideFx: {
      enabled: 1,              // 画面两侧动态特效开关（1 = 开，0 = 关）
      glowAlpha: 0.85          // 两侧光晕强度
    },

    /* ---------- 界面节奏 ---------- */
    ui: {
      hudHeight: 58,
      gameOverDelayFrames: 84 // 最后一条命爆炸后到结算界面的停顿
    },

    /* ---------- 通关结局与记录 ---------- */
    ending: {
      recordsMax: 10,          // 通关档案最多保留多少条记录
      clearDelayFrames: 180,   // 最终关全清后到结局画面的停顿
      lifeBonusPerLife: 3000   // 2.0：30 关通关后每个残机折算的加分
    },

    /* ---------- 2.0 硬核模式 ---------- */
    hardcore: {
      diveIntervalMulBase: 0.62, // 第 1 关的俯冲调度间隔倍率
      diveIntervalMulEnd: 0.28,  // 第 30 关的俯冲调度间隔倍率
      slashCooldownFrames: 60,   // 2.0：硬核模式 K 斩击冷却缩短为 1 秒
      extraDiversBase: 1,        // 第 1 关额外同时俯冲名额
      extraDiversEnd: 2,         // 第 30 关额外同时俯冲名额
      noDiveMulBase: 0.55,       // 归队后不再俯冲等待的倍率
      noDiveMulEnd: 0.28,
      fireIntervalMulBase: 0.62, // 开火间隔倍率
      fireIntervalMulEnd: 0.36,
      fanCount: 3,               // 三发散弹
      fanHalfAngle: 0.34,        // 三发散弹单侧角度
      circleChance: 0.35,        // 圆形轨迹弹概率
      circleCountBase: 2,        // 第 1 关圆形轨迹弹数量
      circleCountEnd: 3,         // 第 30 关圆形轨迹弹数量
      circleSpeedMul: 0.9,
      circleTurnRate: 1.9,       // 圆形轨迹角速度（rad/s）
      circleLifeFrames: 300      // 圆形轨迹弹寿命上限
    },

    /* ---------- 标题页隐藏入口 ---------- */
    secret: {
      hotspotX: 8,             // 隐藏入口点击区域（逻辑坐标）
      hotspotY: 600,
      hotspotW: 140,
      hotspotH: 36,
      invincible: 1            // 1 = 通过隐藏入口开局后自机对子弹/撞机无敌（仍可被 Boss 光束俘虏）
    },

    /* ---------- 音频 ---------- */
    audio: {
      masterVolume: 0.55
    },

    /* ---------- 本地存储 ---------- */
    storage: {
      highScoreKey: 'damifish.highscore.v1',
      mutedKey: 'damifish.muted.v1',
      clearRecordsKey: 'damifish.clears.v1'
    }
  };

  /* 深拷贝一份默认配置，用于调参面板「恢复默认」。 */
  DMY.DefaultConfig = JSON.parse(JSON.stringify(DMY.Config));

  /* 固定时间步长（秒）。 */
  DMY.STEP = 1 / DMY.Config.canvas.fixedHz;
})(window);
