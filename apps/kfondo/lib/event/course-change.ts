/** 거리 1km, 상승고도 50m 이상 달라지면 코스가 바뀐 것으로 본다 */
export const CHANGE_KM = 1;
export const CHANGE_M = 50;

/** 차이가 CHANGE_KM 미만이면 같은 길이. 다른 해 GPX를 빌릴 때도 이 기준을 쓴다 */
export const isSameDistance = (a: number, b: number) => Math.abs(Math.round((a - b) * 100) / 100) < CHANGE_KM;
