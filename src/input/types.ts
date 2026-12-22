export interface InputState {
  moveX: number;
  moveY: number;
  jump: boolean;
  jumpPressed: boolean;
  run: boolean;
  interact: boolean;
  interactPressed: boolean;
  cameraX: number;
  cameraY: number;
}

export function createEmptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    jump: false,
    jumpPressed: false,
    run: false,
    interact: false,
    interactPressed: false,
    cameraX: 0,
    cameraY: 0,
  };
}
