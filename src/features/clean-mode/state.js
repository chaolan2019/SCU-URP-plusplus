export function createCleanModeState() {
  return {
    open: false,
    mobileTab: 'home',
    scoreAnalysisTab: 'overview', // tab 模式下成绩分析子页：overview | analysis
    profile: null,
    schedule: null,
    scores: null,
    newScores: null, // 本地对比快照得到的新增/变动成绩提示
    gpaSandboxRows: null, // 同会话保留 GPA 试算草稿
    applications: null, // 申请中的业务（服务板块动态来源，随站点清单变化）
    catalog: null,
    occupancy: null,
    currentBuilding: null,
    loading: { profile: false, schedule: false, scores: false, room: false },
    roomError: '',
    roomDateOffset: 0, // 0今天 1明天 2后天
    roomFinderCampus: '', // 空教室推荐：选中的校区编号（'' = 自动偏好江安）
    roomFinderMode: 'now', // now | next | section
    roomFinderSection: 5,
    roomFinderResults: null,
    roomFinderTarget: null,
    roomFinderLoading: false,
    roomFinderError: '',
    roomFinderProgress: '',
    selected: { passing: new Set(), scheme: new Set() },
    activeSchemeIdx: 0,
    _schemeUserSelected: false,
    viewWeek: 0, // 0 = 跟随系统当前周
    weekLocked: false, // 用户手动切周后锁定
    _termWeek: 0,
    _termWeekResolved: false,
    uiReady: false,
    _bootRenderSettled: false,
  };
}

export function resetCleanModeData(state) {
  state.profile = null;
  state.schedule = null;
  state.scores = null;
  state.newScores = null;
  state.applications = null;
  state.catalog = null;
  state.occupancy = null;
  state.roomFinderResults = null;
  state.roomFinderTarget = null;
  state.roomFinderLoading = false;
  state.roomFinderError = '';
  state.roomFinderProgress = '';
  state._termWeekResolved = false;
  state._schemeUserSelected = false;
  state._schemeInited = false;
}
