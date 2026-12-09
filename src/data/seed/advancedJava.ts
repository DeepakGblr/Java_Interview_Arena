import { mcq, output, scenario, text, type SeedQuestion } from './helpers'

export const ADVANCED_JAVA: SeedQuestion[] = [
  mcq('b01', 'ADVANCED_JAVA.JMM', 'L4', 3,
    'A worker thread loops `while (!stop) {}` and another thread sets `stop = true`. `stop` is a plain `boolean` field. What can happen?',
    ['The loop always ends promptly', 'The worker may never see the update and spin forever', 'A ConcurrentModificationException', 'Compilation error'],
    1,
    ['Without a happens-before edge there is no visibility guarantee.', 'The JIT may hoist the read out of the loop; marking the field volatile (or using AtomicBoolean) creates the happens-before edge that guarantees visibility.', 'That exception is for collections.', 'It compiles.']),
  mcq('b02', 'ADVANCED_JAVA.SYNC_LOCKS', 'L3', 2,
    'Which statements about `synchronized` are true?',
    ['It is reentrant', 'It guarantees visibility of writes made before releasing the monitor to threads that later acquire it', 'A synchronized static method locks the instance', 'It can be interrupted while waiting for the lock'],
    [0, 1],
    ['A thread holding a monitor can re-acquire it.', 'Monitor release/acquire forms a happens-before edge.', 'Static synchronized methods lock the Class object.', 'Waiting to enter a synchronized block is not interruptible; ReentrantLock.lockInterruptibly is.']),
  mcq('b03', 'ADVANCED_JAVA.EXECUTORS', 'L4', 3,
    '`new ThreadPoolExecutor(4, 16, 60, SECONDS, new LinkedBlockingQueue<>())` — under a burst of 1,000 tasks, how many threads run?',
    ['16', '4 — extra tasks queue in the unbounded queue, so the pool never grows past core size', '1000', 'It throws RejectedExecutionException'],
    1,
    ['Threads above core size are created only when the queue is full.', 'An unbounded queue never fills, so maxPoolSize is never used; this is a common misconfiguration.', 'Thread count is bounded by maxPoolSize at most.', 'An unbounded queue never rejects.']),
  mcq('b04', 'ADVANCED_JAVA.COMPLETABLE_FUTURE', 'L4', 3,
    'You have `CompletableFuture<User> findUser(id)` and `CompletableFuture<Account> findAccount(User u)`. Which combines them without nesting futures?',
    ['`findUser(id).thenApply(this::findAccount)`', '`findUser(id).thenCompose(this::findAccount)`', '`findUser(id).thenAccept(this::findAccount)`', '`findUser(id).join().thenApply(...)`'],
    1,
    ['thenApply would give CompletableFuture<CompletableFuture<Account>>.', 'thenCompose flattens (flatMap) a function that returns a future.', 'thenAccept discards the result.', 'join() blocks, which defeats async composition.']),
  mcq('b05', 'ADVANCED_JAVA.VIRTUAL_THREADS', 'L4', 3,
    'Which workloads benefit most from virtual threads?',
    ['CPU-bound number crunching', 'High-concurrency request handling that mostly waits on I/O (DB, HTTP)', 'Code that holds a lock across long native calls', 'Replacing a parallel stream'],
    1,
    ['Virtual threads add no CPU; carrier threads are still limited by core count.', 'Blocking I/O unmounts the virtual thread, so thousands of waiting tasks share a few carriers.', 'Pinned virtual threads (native frames) block their carrier; that is the anti-pattern.', 'Parallel streams are for CPU work.']),
  mcq('b06', 'ADVANCED_JAVA.GC', 'L4', 3,
    'Your service needs consistently low pause times (<1 ms) on a large heap (64 GB). Which collector is the natural first choice on JDK 21+?',
    ['Serial GC', 'Parallel GC', 'Generational ZGC', 'CMS'],
    2,
    ['Serial is for small heaps and single cores.', 'Parallel optimises throughput with longer stop-the-world pauses.', 'ZGC does concurrent compaction with sub-millisecond pauses largely independent of heap size; it is generational since JDK 21 and the default ZGC mode since JDK 23.', 'CMS was removed in JDK 14.']),
  mcq('b07', 'ADVANCED_JAVA.CONCURRENT_COLLECTIONS', 'L4', 2,
    'Why is `map.computeIfAbsent(k, f)` on a `ConcurrentHashMap` preferred over `if (!map.containsKey(k)) map.put(k, f.apply(k))`?',
    ['It is faster for single-threaded code', 'It is atomic: the check-then-act cannot race and f runs at most once per absent key', 'It allows null values', 'It locks the whole map'],
    1,
    ['Speed is not the point.', 'The containsKey/put pair is a race: two threads can both see "absent" and both compute.', 'ConcurrentHashMap rejects null keys and values.', 'It locks only the bin, not the whole map (keep f short and non-recursive).']),
  mcq('b08', 'ADVANCED_JAVA.JVM_ARCH', 'L3', 2,
    'Where do class metadata (method bytecode, constant pools) live in a HotSpot JVM since Java 8?',
    ['PermGen', 'Metaspace (native memory)', 'The young generation', 'Thread stacks'],
    1,
    ['PermGen was removed in Java 8.', 'Metaspace is allocated in native memory and grows dynamically; cap it with -XX:MaxMetaspaceSize.', 'The heap holds objects, not class metadata.', 'Stacks hold frames and locals.']),

  output('b09', 'ADVANCED_JAVA.COMPLETABLE_FUTURE', 'L4', 3, 'CompletableFuture exception handling',
    `import java.util.concurrent.*;

public class Main {
    public static void main(String[] args) {
        String r = CompletableFuture.supplyAsync(() -> 10)
            .thenApply(x -> x / 0)
            .thenApply(x -> "value " + x)
            .exceptionally(ex -> "recovered: " + ex.getCause().getClass().getSimpleName())
            .join();
        System.out.println(r);
        String h = CompletableFuture.completedFuture(5)
            .handle((v, ex) -> ex == null ? "ok " + v : "err")
            .join();
        System.out.println(h);
    }
}`, 'recovered: ArithmeticException\nok 5',
    'The exception skips the remaining thenApply stages and reaches exceptionally, wrapped in a CompletionException (hence getCause()). handle sees both value and exception.'),
  output('b10', 'ADVANCED_JAVA.SYNC_LOCKS', 'L3', 3, 'Thread join and shared counter',
    `import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws Exception {
        AtomicInteger counter = new AtomicInteger();
        Thread[] ts = new Thread[4];
        for (int i = 0; i < ts.length; i++) {
            ts[i] = new Thread(() -> { for (int j = 0; j < 1000; j++) counter.incrementAndGet(); });
            ts[i].start();
        }
        for (Thread t : ts) t.join();
        System.out.println(counter.get());
        System.out.println(counter.compareAndSet(4000, 1) + " " + counter.get());
    }
}`, '4000\ntrue 1',
    'AtomicInteger increments are atomic, so 4 × 1000 = 4000 exactly once all threads are joined. compareAndSet succeeds because the current value is 4000.'),
  output('b11', 'ADVANCED_JAVA.JVM_ARCH', 'L3', 3, 'Static initialisation order',
    `public class Main {
    static class A {
        static { System.out.println("A static"); }
        { System.out.println("A instance"); }
        A() { System.out.println("A ctor"); }
    }
    static class B extends A {
        static { System.out.println("B static"); }
        { System.out.println("B instance"); }
        B() { System.out.println("B ctor"); }
    }
    public static void main(String[] args) {
        new B();
        new B();
    }
}`, 'A static\nB static\nA instance\nA ctor\nB instance\nB ctor\nA instance\nA ctor\nB instance\nB ctor',
    'Classes are initialised once, superclass first. Each construction runs the parent instance initialisers and constructor before the child\'s.'),
  output('b12', 'ADVANCED_JAVA.VIRTUAL_THREADS', 'L4', 3, 'Virtual threads with an executor',
    `import java.util.*;
import java.util.concurrent.*;

public class Main {
    public static void main(String[] args) throws Exception {
        List<Future<Integer>> futures = new ArrayList<>();
        try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 1; i <= 5; i++) {
                int n = i;
                futures.add(ex.submit(() -> { Thread.sleep(10); return n * n; }));
            }
        }
        int sum = 0;
        for (Future<Integer> f : futures) sum += f.get();
        System.out.println(sum);
        System.out.println(Thread.ofVirtual().unstarted(() -> {}).isVirtual());
    }
}`, '55\ntrue',
    'ExecutorService is AutoCloseable since JDK 19: close() waits for submitted tasks. 1+4+9+16+25 = 55.'),

  text('b13', 'CONCEPTUAL', 'ADVANCED_JAVA.VIRTUAL_THREADS', 'L4', 4, 'Virtual threads: pinning and when not to use them',
    'You are migrating a Spring Boot 4 service to `spring.threads.virtual.enabled=true`. What is pinning, how do you detect it, and when would virtual threads *not* help?',
    '- Virtual threads are cheap JVM-scheduled threads mounted on a small pool of carrier (platform) threads. Blocking I/O unmounts them.\n- **Pinning**: the virtual thread cannot unmount and blocks its carrier. Historically this happened inside `synchronized` blocks; JDK 24 (JEP 491) removed most synchronized pinning. Native frames (JNI, some class initialisation) still pin.\n- Detect it with JFR event `jdk.VirtualThreadPinned`; older JDKs also had `-Djdk.tracePinnedThreads`.\n- They don\'t help CPU-bound work; when the bottleneck is downstream (a DB pool of 10 connections still serialises requests, so size pools and use semaphores); or with ThreadLocal-heavy code (millions of copies — prefer ScopedValue).\n- Don\'t pool virtual threads; limit concurrency with semaphores instead.\n- Check that libraries (JDBC drivers, HTTP clients) are virtual-thread friendly.',
    ['mount/unmount model', 'pinning causes incl. JDK 24 change', 'detection via JFR', 'downstream limits (DB pool)', 'ThreadLocal/no pooling advice'],
    ['What blocks the carrier thread?', 'Which JFR event shows it?', 'Does a bigger thread count fix a 10-connection DB pool?']),
  text('b14', 'CONCEPTUAL', 'ADVANCED_JAVA.JMM', 'L4', 4, 'Double-checked locking and safe publication',
    'Explain why classic double-checked locking for a lazy singleton was broken before `volatile` was fixed in Java 5, and give two correct ways to lazily initialise a singleton today.',
    '- Without volatile, the write of the reference can be reordered before the constructor\'s field writes, so another thread may see a non-null but partially constructed object. There is no happens-before edge between the unsynchronised read and the write.\n- Fix 1: declare the field `volatile`. The JSR-133 memory model guarantees a volatile write happens-before a subsequent read.\n- Fix 2: the initialization-on-demand holder idiom: `private static class Holder { static final X INSTANCE = new X(); }`. Class initialisation is lazy and thread-safe by the JLS.\n- Fix 3: an enum singleton.\n- In Spring, beans are singletons managed by the container, so you rarely hand-roll this.',
    ['reordering/partial construction', 'happens-before', 'volatile fix', 'holder idiom/enum'],
    ['What can the JIT reorder inside `instance = new X()`?', 'Class initialisation has its own locking.']),
  text('b15', 'CONCEPTUAL', 'ADVANCED_JAVA.EXECUTORS', 'L4', 3, 'Sizing thread pools',
    'How would you size a thread pool for (a) CPU-bound image processing and (b) a service that calls a slow downstream API? What rejection policy would you use and why?',
    '- CPU-bound: about N cores (or N+1); more threads only add context switching.\n- I/O-bound: N × (1 + wait/compute), e.g. 8 cores with 90% waiting gives ~80 threads. Better: virtual threads plus a semaphore matching the downstream capacity.\n- Always use a bounded queue so memory can\'t blow up and back-pressure becomes visible.\n- Rejection: `CallerRunsPolicy` slows the producer (natural back-pressure); `AbortPolicy` fails fast with a 503-style error; never silently discard work you need.\n- Name your threads (ThreadFactory), expose metrics (Micrometer ExecutorServiceMetrics), and set timeouts on downstream calls.',
    ['CPU vs IO formula', 'bounded queue', 'rejection policy reasoning', 'downstream capacity/timeouts', 'observability'],
    ['Little\'s law / wait-to-compute ratio.', 'What happens with an unbounded queue under overload?']),
  text('b16', 'CONCEPTUAL', 'ADVANCED_JAVA.STRUCTURED_CONCURRENCY', 'L5', 4, 'Structured concurrency and scoped values',
    'What problem do structured concurrency and scoped values solve compared to raw `ExecutorService` + `ThreadLocal`? What is their status in JDK 25?',
    '- Structured concurrency (`StructuredTaskScope`) treats a group of subtasks as one unit: they can\'t outlive the scope, failure in one cancels its siblings (e.g. shut down on failure), and cancellation and errors propagate. This avoids leaked threads and orphaned work, and thread dumps show the task hierarchy.\n- Scoped values (`ScopedValue`) are immutable, bounded-lifetime context (request id, user) inherited by child tasks cheaply. They suit millions of virtual threads better than ThreadLocal, which is mutable, unbounded and copied on inheritance.\n- Status: ScopedValue became final in JDK 25 (JEP 506). Structured concurrency is still a preview API in JDK 25 (fifth preview, JEP 505, with a revised `StructuredTaskScope.open()` API), so production use needs `--enable-preview` or waiting for finalisation.',
    ['subtask lifetime & cancellation', 'error propagation', 'ScopedValue vs ThreadLocal', 'preview vs final status'],
    ['What happens to sibling tasks when one fails?', 'Which of the two is final in JDK 25?']),

  scenario('b17', 'ADVANCED_JAVA.GC', 'L5', 4, 'p99 latency spikes every few minutes',
    'An order service on JDK 21 (G1, 8 GB heap) shows p99 latency jumping from 40 ms to 2.5 s every ~4 minutes. CPU is normal. Diagnose and propose fixes.',
    [
      { label: 'GC log excerpt', content: '[240.112s][info][gc] GC(311) Pause Young (Normal) (G1 Evacuation Pause) 6020M->5890M(8192M) 38.211ms\n[241.990s][info][gc] GC(312) Pause Young (Concurrent Start) (G1 Humongous Allocation) 7012M->6950M(8192M) 41.007ms\n[243.551s][info][gc] GC(313) To-space exhausted\n[243.552s][info][gc] GC(313) Pause Full (G1 Compaction Pause) 8100M->5701M(8192M) 2391.004ms' },
      { label: 'Heap histogram (top)', content: ' num   #instances   #bytes  class name\n   1:      1210   2910331200  [B  (byte[])\n   2:   8100212    259206784  java.lang.String\n   3:      1203     28872000  com.shop.export.ReportBuffer' },
    ],
    '- **Root cause:** humongous allocations (byte[] ≥ half a G1 region; at an 8 GB heap regions are ~4 MB) from ReportBuffer exports. Humongous objects go straight into old-gen regions, fragment the heap and trigger "To-space exhausted", which leads to a **Full GC of ~2.4 s**. That is the p99 spike.\n- Evidence: the "G1 Humongous Allocation" cause, To-space exhausted, the Pause Full line, and 1,210 byte[] totalling ~2.9 GB.\n- **Fixes:** stream exports in chunks instead of buffering whole reports in memory; reuse or pool buffers; if large arrays are unavoidable, raise `-XX:G1HeapRegionSize` (e.g. 16m) so they aren\'t humongous; give the heap more headroom or reduce live set; consider generational ZGC for pause-sensitive services.\n- **Verify:** compare GC logs before and after, track the JFR allocation profile, and alert on Full GC count with Micrometer.',
    ['identifies Full GC as spike', 'humongous allocations', 'ties to ReportBuffer exports', 'concrete fixes', 'verification plan'],
    ['Which GC log line has the 2.4 s pause?', 'What is a humongous object in G1?']),
  scenario('b18', 'ADVANCED_JAVA.SYNC_LOCKS', 'L4', 4, 'Service hangs: thread dump analysis',
    'After a deploy, the transfer endpoint stops responding under load; restarting helps for a while. Here is a trimmed thread dump. What is wrong and how do you fix it?',
    [{ label: 'jstack excerpt', content: '"http-nio-8080-exec-17" #88 waiting for monitor entry\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat com.bank.TransferService.transfer(TransferService.java:41)\n\t- waiting to lock <0x000000070f1a2b10> (a com.bank.Account)\n\t- locked <0x000000070f1a2c88> (a com.bank.Account)\n\n"http-nio-8080-exec-23" #94 waiting for monitor entry\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat com.bank.TransferService.transfer(TransferService.java:41)\n\t- waiting to lock <0x000000070f1a2c88> (a com.bank.Account)\n\t- locked <0x000000070f1a2b10> (a com.bank.Account)\n\nFound one Java-level deadlock:\n=============================' },
      { label: 'TransferService.java', content: 'void transfer(Account from, Account to, BigDecimal amt) {\n  synchronized (from) {\n    synchronized (to) {   // line 41\n      from.debit(amt); to.credit(amt);\n    }\n  }\n}' }],
    '- **Classic lock-ordering deadlock:** thread 17 holds A(…c88) and waits for B(…b10); thread 23 holds B and waits for A. That happens with concurrent transfers A→B and B→A.\n- **Fix:** acquire locks in a global order (e.g. by account id: lock min(id) then max(id)), or use `tryLock` with a timeout and retry. Even better in a real banking system: don\'t lock JVM objects at all, because they don\'t work across multiple instances. Use database row locks (`SELECT … FOR UPDATE` in id order) or optimistic locking with a version column, inside one transaction.\n- Also add a deadlock or stuck-thread health indicator and alerting, and a load test with opposite-direction transfers.',
    ['reads the deadlock correctly', 'lock ordering fix', 'multi-instance problem → DB locking', 'prevention/testing'],
    ['Compare the "locked" and "waiting to lock" addresses.', 'What if the service runs 3 replicas?']),
  scenario('b19', 'ADVANCED_JAVA.PROFILING', 'L5', 4, 'CPU at 100% after a release',
    'After a release, CPU on all pods is pinned at 100% and throughput halved. An async-profiler flame graph summary is below. What is happening and what do you change?',
    [{ label: 'async-profiler (cpu) top frames', content: '62.4%  java.util.regex.Pattern.compile\n       <- com.shop.validation.SkuValidator.isValid\n       <- com.shop.api.CartController.addItem\n18.1%  java.util.regex.Pattern$Loop.match\n 7.3%  G1 Young GC threads\n' },
      { label: 'SkuValidator (new code)', content: 'boolean isValid(String sku) {\n  return sku.matches("^[A-Z]{3}-(\\\\d+)+-[A-Z0-9]{4}$");\n}' }],
    '- `String.matches` compiles the regex on **every call** (62% CPU in Pattern.compile), and the extra allocation adds GC pressure. Fix: precompile once as `private static final Pattern SKU = Pattern.compile(…)`.\n- The pattern `(\\d+)+` is a nested quantifier: **catastrophic backtracking (ReDoS)** on inputs like "ABC-1111111111111111111x". Fix: rewrite it as `^[A-Z]{3}-\\d+-[A-Z0-9]{4}$`, cap the input length, or validate with a parser.\n- Add a JMH benchmark or a load test and a regression alert on CPU per request.',
    ['per-call compile', 'precompile static Pattern', 'catastrophic backtracking', 'input limits / test'],
    ['What does String.matches do internally?', 'Look at the nested quantifier.']),
  scenario('b20', 'ADVANCED_JAVA.VIRTUAL_THREADS', 'L5', 4, 'Virtual threads enabled, throughput did not improve',
    'You enabled virtual threads in a Spring Boot 4 service. Concurrency went up, but throughput stayed flat and p99 got worse. Metrics are below. Explain why and fix it.',
    [{ label: 'metrics', content: 'tomcat.threads.busy (virtual): ~2,400\nhikaricp.connections.active: 10/10\nhikaricp.connections.pending: 2,350\nhikaricp.connections.acquire p99: 4,800 ms\ndb.cpu: 35%\n' }],
    '- Virtual threads removed the thread-pool limit, but the **HikariCP pool (10 connections)** is now the bottleneck: 2,350 requests wait for a connection (acquire p99 4.8 s). More concurrency only lengthened the queue.\n- The DB is at 35% CPU, so it has headroom. Raise the pool size moderately (measure; e.g. 20–40), make queries faster, and shorten transaction scope so no connection is held during remote calls.\n- Add back-pressure: limit concurrency to what downstreams can handle (a Semaphore or bulkhead), and fail fast with 503 or a shorter `connectionTimeout` instead of piling up.\n- Check for `synchronized` pinning in drivers (JFR VirtualThreadPinned) on older JDKs.',
    ['identifies pool bottleneck', 'reads pending/acquire metrics', 'pool sizing + transaction scope', 'back-pressure/bulkhead'],
    ['Which number is suspicious: active 10/10?', 'Do virtual threads make the DB pool bigger?']),
]
