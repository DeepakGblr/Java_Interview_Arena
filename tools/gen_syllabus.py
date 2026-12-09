"""Generates src/data/syllabus.json (subjects -> topics -> subtopics) from a compact definition.
Run: python3 tools/gen_syllabus.py > src/data/syllabus.json
Tracks: S=SERVICE P=PRODUCT F=FINTECH X=SENIOR.  core=True -> counts for promotion at its level."""
import json
import sys

T = {"S": "SERVICE", "P": "PRODUCT", "F": "FINTECH", "X": "SENIOR"}
ALL = "SPFX"

SUBJECTS = [
 ("CORE_JAVA", "A", "Core Java", "Language fundamentals through modern Java 25 features.", [
  ("OOP", "OOP principles & SOLID basics", "L1", True, ALL, ["Encapsulation", "Inheritance vs composition", "Polymorphism & dynamic dispatch", "Abstract classes vs interfaces"]),
  ("STRINGS", "String internals & string pool", "L1", True, "SPF", ["Immutability", "String pool & intern()", "StringBuilder vs StringBuffer", "Compact strings"]),
  ("COLLECTIONS", "Collections framework", "L1", True, ALL, ["List / Set / Map hierarchy", "ArrayList vs LinkedList", "TreeMap & Comparable/Comparator", "Fail-fast vs fail-safe iterators", "Sequenced collections"]),
  ("HASHMAP", "HashMap internals, equals & hashCode", "L1", True, ALL, ["Buckets, treeification, resize", "equals/hashCode contract", "Mutable keys pitfalls"]),
  ("GENERICS", "Generics & wildcards", "L2", True, "SPF", ["Type erasure", "PECS (extends/super)", "Bounded types", "Generic methods"]),
  ("EXCEPTIONS", "Exceptions & error handling", "L1", True, ALL, ["Checked vs unchecked", "try-with-resources", "Exception chaining", "finally edge cases"]),
  ("STREAMS", "Streams, lambdas & functional interfaces", "L2", True, ALL, ["Intermediate vs terminal ops", "Collectors & groupingBy", "Laziness & short-circuiting", "Parallel streams pitfalls", "Gatherers"]),
  ("OPTIONAL", "Optional & null handling", "L2", False, "SPF", ["Optional API", "When not to use Optional"]),
  ("MODERN_JAVA", "Modern Java 17–25 features", "L2", True, ALL, ["Records", "Sealed classes", "Pattern matching for switch & instanceof", "Record patterns", "Text blocks", "var", "Preview vs final features"]),
  ("IMMUTABILITY", "Immutability & defensive copying", "L2", False, "PFX", []),
 ]),
 ("ADVANCED_JAVA", "B", "Advanced Java & JVM", "JVM internals, memory, GC and concurrency.", [
  ("JVM_ARCH", "JVM architecture & class loading", "L3", True, "PFX", ["Class loader delegation", "Bytecode & JIT tiers", "Memory areas (heap, stack, metaspace)"]),
  ("GC", "Garbage collection", "L4", True, "PFX", ["G1", "ZGC & generational ZGC", "GC logs & tuning flags", "Compact object headers"]),
  ("JMM", "Java Memory Model & happens-before", "L4", True, "PFX", ["Visibility & volatile", "Reordering", "Safe publication"]),
  ("SYNC_LOCKS", "Synchronization & locks", "L3", True, "PFX", ["synchronized & monitors", "ReentrantLock / ReadWriteLock / StampedLock", "Deadlock, livelock, starvation"]),
  ("EXECUTORS", "Executors & thread pools", "L4", True, "PFX", ["ThreadPoolExecutor parameters", "Rejection policies", "Sizing pools"]),
  ("COMPLETABLE_FUTURE", "CompletableFuture & async composition", "L4", True, "PFX", ["thenCompose vs thenApply", "Exception handling", "Custom executors"]),
  ("CONCURRENT_COLLECTIONS", "Concurrent collections", "L4", True, "PF", ["ConcurrentHashMap internals", "CopyOnWriteArrayList", "BlockingQueue variants"]),
  ("VIRTUAL_THREADS", "Virtual threads", "L4", True, "PFX", ["Carrier threads & mounting", "Pinning and how to detect it", "When not to use virtual threads"]),
  ("STRUCTURED_CONCURRENCY", "Structured concurrency & scoped values", "L5", False, "PX", []),
  ("PROFILING", "Profiling (JFR, async-profiler)", "L5", True, "FX", ["Flight recorder", "Flame graphs", "Allocation profiling"]),
 ]),
 ("SPRING_FRAMEWORK", "C", "Spring Framework 7", "Container, AOP, MVC and transaction internals.", [
  ("IOC_DI", "IoC & dependency injection", "L2", True, ALL, ["Constructor vs field injection", "@Qualifier / @Primary", "Circular dependencies"]),
  ("BEAN_LIFECYCLE", "Bean lifecycle & scopes", "L3", True, ALL, ["BeanPostProcessor", "@PostConstruct / @PreDestroy", "Singleton vs prototype vs request"]),
  ("APP_CONTEXT", "ApplicationContext & events", "L3", False, "SPF", []),
  ("AOP_PROXIES", "AOP & proxies (JDK vs CGLIB)", "L3", True, "PFX", ["Pointcuts & advice", "Proxy limitations", "Self-invocation"]),
  ("MVC", "Spring MVC request flow", "L2", True, ALL, ["DispatcherServlet", "Filters vs interceptors", "Argument resolvers"]),
  ("TRANSACTIONAL", "@Transactional pitfalls", "L3", True, ALL, ["Propagation", "Rollback rules", "Self-invocation", "readOnly & isolation"]),
  ("NULL_SAFETY", "Null-safety with JSpecify", "L4", False, "PX", []),
 ]),
 ("SPRING_BOOT", "D", "Spring Boot 4", "Building, testing and shipping Boot 4 services.", [
  ("AUTOCONFIG", "Auto-configuration internals & starters", "L3", True, ALL, ["@Conditional annotations", "Writing a starter", "Modular starters in Boot 4"]),
  ("CONFIG_PROPS", "@ConfigurationProperties & profiles", "L2", True, ALL, []),
  ("REST_DESIGN", "REST API design & API versioning", "L2", True, ALL, ["Resource modelling", "Built-in API versioning", "Pagination & filtering", "Idempotent endpoints"]),
  ("VALIDATION_ERRORS", "Validation & ProblemDetail error handling", "L2", True, ALL, ["Bean Validation", "@RestControllerAdvice", "RFC 9457 ProblemDetail"]),
  ("REST_CLIENT", "RestClient & HTTP interface clients", "L3", True, "PFX", ["RestClient", "@HttpExchange interfaces", "Timeouts & retries"]),
  ("ACTUATOR_OBS", "Actuator, logging & observability", "L3", True, "PFX", ["Health groups & probes", "Micrometer metrics", "Structured logging"]),
  ("CACHING", "Caching abstraction", "L3", False, "PFX", []),
  ("TESTING", "Testing slices & Testcontainers", "L2", True, ALL, ["@WebMvcTest", "@DataJpaTest", "Testcontainers & @ServiceConnection", "JUnit 5 & Mockito"]),
  ("BOOT4_MIGRATION", "Boot 3 → 4 migration", "L4", True, "PFX", ["Jakarta EE 11", "Jackson 3", "Removed/deprecated APIs", "Migration strategy"]),
  ("PACKAGING", "Docker images, AOT & GraalVM native trade-offs", "L4", False, "PFX", ["Layered jars & buildpacks", "CDS / AOT cache", "Native image trade-offs"]),
 ]),
 ("SPRING_SECURITY", "E", "Spring Security 7", "Authentication, authorization and API security.", [
  ("FILTER_CHAIN", "Security filter chain", "L3", True, "SPFX", []),
  ("AUTHN_AUTHZ", "Authentication vs authorization", "L2", True, ALL, []),
  ("JWT", "JWT & refresh-token rotation", "L3", True, ALL, ["Signing & validation", "Refresh rotation & revocation", "Where to store tokens"]),
  ("OAUTH2", "OAuth2 / OIDC & Authorization Server", "L4", True, "PFX", ["Grant types", "Resource server", "Spring Authorization Server"]),
  ("METHOD_SECURITY", "Method security", "L3", False, "PF", []),
  ("CORS_CSRF", "CORS & CSRF", "L3", True, ALL, []),
  ("PASSWORDS", "Password storage", "L2", False, "SPF", []),
  ("OWASP_API", "OWASP API Security Top 10", "L4", True, "FX", []),
 ]),
 ("SQL_DATABASES", "F", "SQL & Databases", "Querying, indexing, transactions and scaling relational data.", [
  ("JOINS", "Joins & subqueries", "L1", True, ALL, []),
  ("WINDOW_CTE", "Window functions & CTEs", "L3", True, "PF", []),
  ("INDEXES", "Indexes (B-tree, composite, covering)", "L3", True, ALL, ["Composite index column order", "Covering indexes", "When indexes are not used"]),
  ("EXPLAIN", "EXPLAIN ANALYZE & query tuning", "L3", True, "PFX", []),
  ("TRANSACTIONS", "Transactions, isolation levels & anomalies", "L3", True, ALL, ["Dirty / non-repeatable / phantom reads", "MVCC", "Serializable vs repeatable read"]),
  ("LOCKING", "Locking & deadlocks", "L4", True, "FX", []),
  ("NORMALIZATION", "Normalization & schema design", "L2", True, ALL, []),
  ("PARTITION_SHARD", "Partitioning & sharding", "L5", True, "PFX", []),
  ("PG_VS_MYSQL", "PostgreSQL vs MySQL", "L4", False, "PFX", []),
  ("CONNECTION_POOL", "Connection pooling (HikariCP)", "L3", True, "PFX", ["Pool sizing", "Pool exhaustion diagnosis", "Timeouts & leak detection"]),
 ]),
 ("JPA_HIBERNATE", "G", "JPA / Hibernate 7", "ORM mapping, performance and concurrency.", [
  ("ENTITY_LIFECYCLE", "Entity lifecycle & persistence context", "L2", True, ALL, []),
  ("CACHES", "First & second-level cache", "L3", False, "PF", []),
  ("FETCHING", "Lazy vs eager fetching", "L2", True, ALL, []),
  ("N_PLUS_ONE", "N+1 problem & fixes", "L3", True, ALL, ["Fetch joins", "Entity graphs", "Batch fetching"]),
  ("CASCADING", "Cascading & orphan removal", "L2", False, "SPF", []),
  ("JPA_LOCKING", "Optimistic & pessimistic locking", "L4", True, "PFX", []),
  ("BATCHING", "Batch inserts & bulk operations", "L4", False, "PF", []),
  ("PROJECTIONS", "Projections & DTO queries", "L3", False, "PF", []),
 ]),
 ("MICROSERVICES", "H", "Microservices", "Boundaries, communication and resilience.", [
  ("BOUNDARIES_DDD", "Service boundaries & DDD", "L4", True, "PFX", []),
  ("GATEWAY_DISCOVERY", "API gateway & service discovery", "L4", True, "SPFX", []),
  ("COMMUNICATION", "REST vs gRPC vs messaging", "L4", True, "PFX", []),
  ("RESILIENCE", "Resilience4j: timeouts, retries, circuit breakers, bulkheads", "L5", True, "PFX", ["Timeouts first", "Retry with backoff & jitter", "Circuit breaker states", "Bulkheads"]),
  ("IDEMPOTENCY", "Idempotency keys", "L4", True, "PFX", []),
  ("SAGA_OUTBOX", "Saga & transactional outbox", "L5", True, "FX", ["Choreography vs orchestration", "Outbox + CDC", "Compensations"]),
  ("TRACING", "Distributed tracing", "L5", True, "PFX", []),
  ("MODULITH", "Modular monolith with Spring Modulith", "L5", False, "PX", []),
 ]),
 ("KAFKA_MESSAGING", "I", "Kafka & Messaging", "Event streaming semantics and operations.", [
  ("KAFKA_BASICS", "Brokers, topics, partitions", "L4", True, "PFX", []),
  ("CONSUMER_GROUPS", "Consumer groups, offsets & commit strategies", "L4", True, "PFX", ["Rebalancing", "Auto vs manual commit", "Consumer lag"]),
  ("REPLICATION", "Replication, ISR & acks", "L5", True, "PFX", []),
  ("DELIVERY_SEMANTICS", "Delivery semantics, idempotent producer & transactions", "L5", True, "PFX", ["At-least-once vs exactly-once", "Idempotent producer", "Kafka transactions"]),
  ("RETRY_DLQ", "Retry topics & DLQ", "L5", True, "PF", []),
  ("ORDERING", "Ordering guarantees", "L5", True, "PFX", []),
  ("SCHEMA_EVOLUTION", "Schema evolution (Avro/Protobuf + registry)", "L6", False, "FX", []),
 ]),
 ("SYSTEM_DESIGN", "J", "System Design", "LLD machine coding and HLD of distributed systems.", [
  ("SOLID_PATTERNS", "SOLID & design patterns", "L2", True, ALL, ["Creational", "Structural", "Behavioural"]),
  ("LLD", "LLD machine coding", "L3", True, "PFX", ["Parking lot", "Rate limiter", "Splitwise", "Elevator", "LRU cache", "BookMyShow"]),
  ("HLD_CLASSICS", "HLD of common systems", "L5", True, "PFX", ["URL shortener", "Payment system", "Notification service", "Chat", "News feed"]),
  ("CAP_CONSISTENCY", "CAP, PACELC & consistency models", "L6", True, "PFX", []),
  ("CACHING_STRATEGIES", "Caching strategies", "L4", True, "PFX", []),
  ("RATE_LIMITING_LB", "Rate limiting & load balancing", "L5", True, "PFX", []),
  ("DISTRIBUTED_LOCKS", "Distributed locks", "L6", False, "FX", []),
  ("EVENT_SOURCING_CQRS", "Event sourcing & CQRS", "L6", True, "FX", []),
  ("CAPACITY", "Capacity estimation", "L5", True, "PX", []),
  ("DESIGN_REVIEWS", "Design reviews & system ownership", "L7", True, "X", []),
 ]),
 ("CLOUD_DEVOPS", "K", "Cloud, DevOps & Production", "Shipping, running and debugging services in production.", [
  ("GIT_MAVEN", "Git workflows & Maven", "L1", True, ALL, []),
  ("DOCKER", "Docker", "L3", True, ALL, []),
  ("KUBERNETES", "Kubernetes basics", "L5", True, "PFX", ["Pods & deployments", "Probes", "HPA", "ConfigMaps & secrets"]),
  ("CICD", "CI/CD", "L3", False, "SPFX", []),
  ("LINUX", "Linux basics", "L2", False, ALL, []),
  ("AWS", "AWS core services", "L4", False, "SPFX", ["EC2 / ECS / EKS", "RDS", "S3", "SQS / SNS"]),
  ("OBSERVABILITY", "Observability: logs, metrics, traces (OpenTelemetry)", "L5", True, "PFX", []),
  ("DUMPS", "Thread & heap dump analysis", "L4", True, "FX", []),
  ("INCIDENTS", "Incident response", "L6", True, "FX", []),
  ("MIGRATION_STRATEGY", "Migration strategy (Boot 3→4, monolith→modular)", "L7", True, "FX", []),
  ("COST_RELIABILITY", "Cost & reliability trade-offs", "L7", True, "X", []),
 ]),
 ("DSA", "L", "Data Structures & Algorithms", "Problem-solving patterns; every problem is tagged with pattern and difficulty.", [
  ("ARRAYS_STRINGS", "Arrays & strings", "L1", True, ALL, []),
  ("HASHING", "Hashing", "L1", True, ALL, []),
  ("TWO_POINTERS", "Two pointers", "L1", True, ALL, []),
  ("SLIDING_WINDOW", "Sliding window", "L2", True, "SP", []),
  ("STACKS_QUEUES", "Stacks & queues", "L1", True, ALL, []),
  ("LINKED_LISTS", "Linked lists", "L1", True, "SP", []),
  ("TREES_BST", "Trees & BST", "L2", True, "SP", []),
  ("HEAPS", "Heaps", "L3", True, "P", []),
  ("GRAPHS", "Graphs (BFS/DFS, topo sort, Dijkstra)", "L3", True, "P", ["BFS / DFS", "Topological sort", "Dijkstra"]),
  ("BACKTRACKING", "Recursion & backtracking", "L2", True, "P", []),
  ("BINARY_SEARCH", "Binary search & search on answer", "L2", True, "SP", []),
  ("DP", "Dynamic programming", "L3", True, "P", []),
  ("GREEDY", "Greedy", "L3", False, "P", []),
  ("INTERVALS", "Intervals", "L3", False, "P", []),
 ]),
 ("AI_BACKEND", "M", "AI-Era Backend Skills", "Integrating and reviewing LLM features in Spring applications.", [
  ("SPRING_AI", "Spring AI basics (ChatClient, structured output)", "L3", False, "PX", []),
  ("RAG", "RAG with pgvector", "L4", False, "PX", []),
  ("TOOL_CALLING_MCP", "Tool calling & MCP concepts", "L4", False, "PX", []),
  ("LLM_SECURITY", "Securing & evaluating LLM features", "L5", False, "FX", ["Prompt injection", "Cost & latency control", "Evaluation sets"]),
  ("REVIEW_AI_CODE", "Reviewing AI-generated code", "L2", True, ALL, []),
 ]),
 ("BEHAVIOURAL", "N", "Behavioural & Career", "Storytelling, ownership and offer negotiation.", [
  ("STAR", "STAR stories", "L1", True, ALL, []),
  ("PROJECT_DEEP_DIVE", "Project deep-dive", "L3", True, ALL, []),
  ("CONFLICT", "Conflict & disagreement", "L2", False, ALL, []),
  ("OWNERSHIP_FAILURE", "Ownership & failure", "L3", True, ALL, []),
  ("LEADERSHIP", "Leadership & mentoring", "L6", True, "X", []),
  ("NEGOTIATION", "Salary, notice period & offer negotiation", "L1", False, ALL, []),
 ]),
]


def slug(name: str) -> str:
    out = "".join(ch if ch.isalnum() else "_" for ch in name.upper()).strip("_")
    while "__" in out:
        out = out.replace("__", "_")
    return out


data = []
for scode, letter, sname, sdesc, topics in SUBJECTS:
    data.append({
        "code": scode, "letter": letter, "name": sname, "description": sdesc,
        "topics": [{
            "code": f"{scode}.{tc}", "name": name, "minLevel": lvl, "core": core,
            "tracks": sorted(T[t] for t in tracks),
            "subtopics": [{"code": f"{scode}.{tc}.{slug(sub)}"[:80], "name": sub} for sub in subs],
        } for (tc, name, lvl, core, tracks, subs) in topics],
    })

json.dump(data, sys.stdout, ensure_ascii=False, indent=1)
sys.stdout.write("\n")
print(f"subjects={len(data)} topics={sum(len(s['topics']) for s in data)} "
      f"subtopics={sum(len(t['subtopics']) for s in data for t in s['topics'])}", file=sys.stderr)
