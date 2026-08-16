import type { ApplicationState } from "../../types";

export class StateStore {
    private state: ApplicationState;

    constructor(initialState: ApplicationState = {}) {
        this.state = initialState;
    }

    getState(): ApplicationState {
        return this.state;
    }

    setState(newState: ApplicationState): void {
        this.state = newState;
    }

    updateState(updater: (state: ApplicationState) => ApplicationState): void {
        this.state = updater(this.state);
    }
}
