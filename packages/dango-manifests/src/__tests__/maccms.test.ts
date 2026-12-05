import { describe, expect, it } from 'bun:test'
import maccms from '../manifests/maccms.json' with { type: 'json' }
import danmakuFixture from './fixtures/maccms-danmaku.json' with { type: 'json' }
import detailFixture from './fixtures/maccms-detail.json' with { type: 'json' }
import searchFixture from './fixtures/maccms-search.json' with { type: 'json' }
import { createContractRunner } from './contractRunner.js'
import { mockFetcher } from './mockFetcher.js'

/**
 * Pins the maccms manifest, a source whose hosts all come from user config:
 * search and episodes read a MacCMS site's `api.php/provide/vod` endpoint,
 * episodes split `vod_play_url` into one row per play URL, and danmaku asks a
 * separate `ac=dm` API for that URL, keeping only the last `danum` entries
 * and stripping colors unless the user turns that off.
 */

const config = {
  baseUrl: 'https://vod.example.com/',
  danmakuApiUrl: 'https://dm.example.com',
}

describe('maccms manifest', () => {
  it('search: maps vod rows from the configured site', async () => {
    const { fetcher, calls } = mockFetcher({
      'https://vod.example.com/api.php/provide/vod/?ac=detail&wd=example': {
        body: JSON.stringify(searchFixture),
      },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runSearch({ q: 'example', ...config })

    expect(calls).toHaveLength(1)
    expect(result).toEqual([
      {
        providerIds: { vodId: '101' },
        indexedId: '101',
        title: 'Example Show',
        type: 'Anime',
        imageUrl: 'https://img.example.com/101.jpg',
        year: 2023,
      },
      {
        providerIds: { vodId: '202' },
        indexedId: '202',
        title: 'Example Movie',
        type: 'unknown',
      },
    ])
  })

  it('episodes: one row per play URL, labelled by its play source and numbered within it', async () => {
    const { fetcher } = mockFetcher({
      'https://vod.example.com/api.php/provide/vod/?ac=detail&ids=101': {
        body: JSON.stringify(detailFixture),
      },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runEpisodes({ vodId: '101', ...config })

    expect(result).toEqual([
      {
        providerIds: { url: 'https://play.example.com/a/1.m3u8' },
        indexedId: 'https://play.example.com/a/1.m3u8',
        title: 'lineA - Episode 1',
        episodeNumber: 1,
      },
      {
        providerIds: { url: 'https://play.example.com/a/2.m3u8' },
        indexedId: 'https://play.example.com/a/2.m3u8',
        title: 'lineA - Episode 2',
        episodeNumber: 2,
      },
      {
        providerIds: { url: 'https://play.example.com/b/1.m3u8' },
        indexedId: 'https://play.example.com/b/1.m3u8',
        title: 'lineB - Episode 1',
        episodeNumber: 1,
      },
      {
        providerIds: { url: 'https://play.example.com/t/1.m3u8' },
        indexedId: 'https://play.example.com/t/1.m3u8',
        title: 'source_2 - Trailer',
        episodeNumber: 1,
      },
    ])
  })

  it('episodes: a title with one play URL still yields an array', async () => {
    const single = {
      list: [
        {
          vod_id: 202,
          vod_name: 'Example Movie',
          vod_play_url: 'Full$https://play.example.com/c/1.m3u8',
        },
      ],
    }
    const { fetcher } = mockFetcher({
      'https://vod.example.com/api.php/provide/vod/?ac=detail&ids=202': {
        body: JSON.stringify(single),
      },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runEpisodes({ vodId: '202', ...config })

    expect(result).toEqual([
      {
        providerIds: { url: 'https://play.example.com/c/1.m3u8' },
        indexedId: 'https://play.example.com/c/1.m3u8',
        title: 'source_0 - Full',
        episodeNumber: 1,
      },
    ])
  })

  it('danmaku: keeps the last danum entries and strips colors by default', async () => {
    const { fetcher } = mockFetcher({
      'https://dm.example.com/?ac=dm&url=https%3A%2F%2Fplay.example.com%2Fa%2F1.m3u8':
        { body: JSON.stringify(danmakuFixture) },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runDanmaku({
      url: 'https://play.example.com/a/1.m3u8',
      ...config,
    })

    expect(result).toEqual([
      { p: '12.5,1,16777215', m: 'scrolling' },
      { p: '30,5,16777215', m: 'top comment' },
      { p: '45.25,4,16777215', m: 'bottom comment' },
    ])
  })

  it('danmaku: keeps colors when stripColor is off', async () => {
    const { fetcher } = mockFetcher({
      'https://dm.example.com/?ac=dm&url=https%3A%2F%2Fplay.example.com%2Fa%2F1.m3u8':
        { body: JSON.stringify(danmakuFixture) },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runDanmaku({
      url: 'https://play.example.com/a/1.m3u8',
      ...config,
      stripColor: false,
    })

    expect(result).toEqual([
      { p: '12.5,1,8811256', m: 'scrolling' },
      { p: '30,5,16711680', m: 'top comment' },
      { p: '45.25,4,16777215', m: 'bottom comment' },
    ])
  })

  it('danmaku: a single retained comment still yields one row', async () => {
    const single = {
      code: 23,
      name: 'https://play.example.com/a/1.m3u8',
      danum: 1,
      danmuku: [
        [0, 'top', '#FFFFFF', '', 'status row'],
        [1.5, 'right', '#ff0000', '', 'only comment'],
      ],
    }
    const { fetcher } = mockFetcher({
      'https://dm.example.com/?ac=dm&url=https%3A%2F%2Fplay.example.com%2Fa%2F1.m3u8':
        { body: JSON.stringify(single) },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runDanmaku({
      url: 'https://play.example.com/a/1.m3u8',
      ...config,
    })

    expect(result).toEqual([{ p: '1.5,1,16777215', m: 'only comment' }])
  })

  it('danmaku: a response without a comment list yields no rows', async () => {
    const { fetcher } = mockFetcher({
      'https://dm.example.com/?ac=dm&url=https%3A%2F%2Fplay.example.com%2Fa%2F1.m3u8':
        { body: JSON.stringify({ code: 0, msg: 'not found' }) },
    })
    const runner = createContractRunner(maccms, { fetcher })

    const result = await runner.runDanmaku({
      url: 'https://play.example.com/a/1.m3u8',
      ...config,
    })

    expect(result).toEqual([])
  })
})
