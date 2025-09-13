export function getUrlDomain(url: string): string {
    return new URL(url).hostname
        .split(".")
        .splice(-2)
        .join(".");
}

export function setObjectParams(obj: any, params: any) {
    const result = { ...obj };

    for (const key in params) {
        if (params[key] === undefined)
            delete result[key];
        else
            result[key] = params[key];
    }

    return result;
}
