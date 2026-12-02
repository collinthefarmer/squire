import type { Observable, OperatorFunction } from "rxjs";
import type { PointerStream } from "../pointers";

export type Recognition<T> =
    | { claimed: true; confidence: number; gesture$: Observable<T> }
    | { claimed: false };

export type Recognizer<T> = {
    readonly name: string;
    readonly touches: number;
    readonly absorbs?: boolean;
    recognize(
        pointers: PointerStream[],
        added$?: Observable<PointerStream>,
    ): Observable<Recognition<T>>;
    pipe<U>(op: OperatorFunction<T, U>): Recognizer<U>;
};

export type GestureSource = {
    on<T>(recognizer: Recognizer<T>): Observable<T>;
    readonly active$: Observable<string | null>;
};
