import assert from 'node:assert/strict';
import { videoResponse } from '../src/lib/video-response';
const bytes = Uint8Array.from({length:20},(_,i)=>i);
async function test(range: string | undefined, status: number, expected: number[], extra: Record<string,string> = {}, method='GET') {
  const asset = new Response(bytes.slice(), {headers:{'Content-Type':'video/mp4','Content-Length':'20',ETag:'"film"'}});
  const request = new Request('https://example.test/api/meet-film',{method,headers:{...(range?{Range:range}:{}),...extra}});
  const response = await videoResponse(request,asset);
  assert.equal(response.status,status);
  assert.equal(response.headers.get('accept-ranges'),'bytes');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],expected);
  if(status===206) assert.equal(Number(response.headers.get('content-length')),expected.length);
  if(status===416) assert.equal(response.headers.get('content-range'),'bytes */20');
  return response;
}
await test(undefined,200,[...bytes]);
assert.equal((await test('bytes=0-1',206,[0,1])).headers.get('content-range'),'bytes 0-1/20');
await test('bytes=15-',206,[15,16,17,18,19]);
await test('bytes=-3',206,[17,18,19]);
await test('bytes=18-99',206,[18,19]);
await test('bytes=20-',416,[]);
await test('bytes=-0',416,[]);
await test('bytes=8-2',416,[]);
await test('bytes=0-1,4-5',200,[...bytes]);
await test('bytes=0-1',200,[...bytes],{'If-Range':'"old"'});
await test('bytes=0-1',206,[0,1],{'If-Range':'"film"'});
await test('bytes=0-1',200,[],{},'HEAD');
console.log('Video delivery: full, HEAD, bounded/open/suffix ranges, 416, multipart and If-Range passed.');
