import { setCryptoImplementation } from '@reclaimprotocol/tls';
import { webcryptoCrypto } from '@reclaimprotocol/tls/webcrypto';
import * as AttestorCore from '@reclaimprotocol/attestor-core';
import fs from 'fs/promises';
import { argv, exit } from 'process';
import { randomUUID } from 'crypto';

const fetchResponse = async (i: AttestorCore.CreateClaimOnAttestorOpts<"http">) => {
    const response = await fetch(i.params.url, {
        method: i.params.method,
        headers: {
            ...(i.params.headers ?? {}),
            ...(i.secretParams.headers ?? {}),
            ...(i.secretParams.cookieStr ? { 'Cookie': i.secretParams.cookieStr } : {}),
        },
        body: i.params.body?.toString(),
    });
    const textResponseBody = await response.text();

    return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        content: textResponseBody,
    }
}

const createClaim = async (i: AttestorCore.CreateClaimOnAttestorOpts<"http">, isHttpOff: boolean) => {
    const attestorResult = await AttestorCore.createClaimOnAttestor(i);
    const httpResponse = isHttpOff ? {} : (await fetchResponse(i));
    return { attestorResult, httpResponse };
}

const main = async () => {
    setCryptoImplementation(webcryptoCrypto);
    try {
        const inputArgsMatch = argv.filter(it => it.startsWith('--input=')).map(it => it.substring(8))
        if (!inputArgsMatch || inputArgsMatch.length == 0) {
            console.error('Provider input as `node . --input=path/to/input.json`');
            return;
        }
        const isHttpOff = argv.filter(it => it.startsWith('--http-off')).length != 0;

        const [input] = inputArgsMatch;

        const claimContent = await fs.readFile(input, { encoding: 'utf8' }).then(JSON.parse);

        const response = await createClaim({
            "ownerPrivateKey": "0x00f0f6c991ff852ed2024e6f6acaf9f681d0c3086824536ca1a58295678e5e76",
            ...claimContent,
            client: {
                url: 'wss://attestor.reclaimprotocol.org:444/ws',
            },
            zkEngine: 'gnark',
        }, isHttpOff);
        console.info('[RUNNER] response received')
        const uuid = randomUUID();
        const saveDir = `io/${uuid}`;
        await fs.mkdir(saveDir, { recursive: true });
        await fs.writeFile(`${saveDir}/proof.json`, JSON.stringify(response.attestorResult, undefined, 4));
        const httpInfo = response.httpResponse as any;
        const httpContent = httpInfo?.content;
        delete (httpInfo as any)?.content;
        await fs.writeFile(`${saveDir}/http.json`, JSON.stringify(httpInfo, undefined, 4));
        await fs.writeFile(`${saveDir}/response.txt`, httpContent);
        console.info(`[RUNNER] results put in ${saveDir}`)
        exit(0);
    } catch (error) {
        console.error(error);
    }
}

main();