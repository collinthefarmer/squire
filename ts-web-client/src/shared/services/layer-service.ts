import type { Observable } from "rxjs";
import { distinctUntilChanged, map, shareReplay } from "rxjs/operators";

import type { AppStore } from "@services/store";
import type { ImageService } from "@services/image-service";
import type { ImageLayerState, LayerId } from "@types";

export type LayerView = ImageLayerState & { imageUrl: string | null };

type ImageUrlResolver = Pick<ImageService, "resolveUrl">;

export class LayerService {
    private readonly cache = new Map<LayerId, Observable<LayerView | undefined>>();

    readonly layerIds$: Observable<LayerId[]>;

    constructor(
        private readonly store: AppStore,
        private readonly imageService: ImageUrlResolver,
    ) {
        this.layerIds$ = this.store.layers$.pipe(
            map((layers) => [...layers.keys()]),
            distinctUntilChanged(sameIds),
            shareReplay(1),
        );
    }

    layer$(id: LayerId): Observable<LayerView | undefined> {
        const cached = this.cache.get(id);
        if (cached) return cached;

        const view$ = this.store.layers$.pipe(
            map((layers) => layers.get(id)),
            distinctUntilChanged(),
            map((layer) => this.toView(layer)),
            shareReplay(1),
        );

        this.cache.set(id, view$);
        return view$;
    }

    private toView(layer: ImageLayerState | undefined): LayerView | undefined {
        if (!layer) return undefined;

        const imageUrl = layer.imageRef
            ? this.imageService.resolveUrl(layer.imageRef)
            : null;

        return { ...layer, imageUrl };
    }
}

function sameIds(a: LayerId[], b: LayerId[]): boolean {
    return a.length === b.length && a.every((id, i) => id === b[i]);
}
