export interface MockSegment {
  speaker: 'HR' | 'Candidate';
  text: string;
}

const mockInterview: MockSegment[] = [
  { speaker: 'HR', text: 'Welcome to this technical interview. Can you tell me about your experience with Node.js and when you first started working with it?' },
  { speaker: 'Candidate', text: 'Thank you for having me. I have been working with Node.js for about 4 years now. I started using it for building REST APIs with Express and gradually moved to more complex architectures using microservices. I have experience with event-driven programming and async patterns.' },
  { speaker: 'HR', text: 'Can you explain the Node.js event loop and how it handles asynchronous operations?' },
  { speaker: 'Candidate', text: 'The event loop is the core of Node.js. It allows Node to perform non-blocking I/O operations despite JavaScript being single-threaded. It works in phases - timers, pending callbacks, idle/prepare, poll, check, and close callbacks. When we use async/await or callbacks, the event loop manages the execution order. For example, setTimeout goes to the timers phase, while I/O callbacks go to the poll phase.' },
  { speaker: 'HR', text: 'What is the difference between process.nextTick() and setImmediate()?' },
  { speaker: 'Candidate', text: 'process.nextTick executes before the event loop continues to the next phase, while setImmediate runs in the check phase of the event loop. So nextTick has higher priority. Though honestly I usually just use Promises and async/await in practice.' },
  { speaker: 'HR', text: 'How do you handle error handling in async code in Node.js?' },
  { speaker: 'Candidate', text: 'I use try-catch blocks with async/await. For unhandled rejections, I set up a global handler with process.on unhandledRejection. In Express, I use error middleware. I also use custom error classes to categorize errors like ValidationError, NotFoundError, etc.' },
  { speaker: 'HR', text: 'Can you explain how streams work in Node.js and when would you use them?' },
  { speaker: 'Candidate', text: 'Streams are used for handling large data efficiently without loading everything into memory. There are four types - Readable, Writable, Duplex, and Transform. I have used them for file processing, handling large CSV uploads, and piping HTTP responses. The pipe method connects them together.' },
  { speaker: 'HR', text: 'Tell me about your experience with databases in Node.js applications.' },
  { speaker: 'Candidate', text: 'I have worked with both SQL and NoSQL databases. For MongoDB I use Mongoose with proper schemas and validation. For PostgreSQL I have used Prisma and Sequelize. I focus on proper indexing, connection pooling, and writing efficient queries. I also implement caching with Redis for frequently accessed data.' },
  { speaker: 'HR', text: 'How would you design a real-time notification system?' },
  { speaker: 'Candidate', text: 'I would use WebSockets with Socket.io for real-time communication. The backend would have a pub/sub system using Redis. When an event occurs, it publishes to a channel, and all connected clients subscribed to that channel receive the notification. For offline users, I would queue notifications in a database and deliver them when they reconnect.' },
  { speaker: 'HR', text: 'What security measures do you implement in your Node.js applications?' },
  { speaker: 'Candidate', text: 'I use helmet for HTTP security headers, rate limiting with express-rate-limit, input validation with Joi or Zod, parameterized queries to prevent SQL injection, JWT for authentication with proper expiry. I also implement CORS properly and use environment variables for secrets. HTTPS is mandatory in production.' },
  { speaker: 'HR', text: 'Can you explain the concept of clustering in Node.js?' },
  { speaker: 'Candidate', text: 'Um, clustering is when you run multiple instances of your app. Node has a cluster module that forks the main process. Each worker runs on its own thread. It helps utilize multiple CPU cores since Node is single-threaded. I think PM2 handles this automatically in production.' },
  { speaker: 'HR', text: 'How do you approach testing in Node.js projects?' },
  { speaker: 'Candidate', text: 'I write unit tests with Jest, integration tests for API endpoints using Supertest, and sometimes end-to-end tests. I aim for good code coverage but focus on critical business logic. I mock external services and database calls in unit tests. CI/CD pipelines run tests automatically before deployment.' },
  { speaker: 'HR', text: 'Describe a challenging performance issue you solved in a Node.js application.' },
  { speaker: 'Candidate', text: 'We had a memory leak in production where the app would gradually consume more memory and crash. I used Node inspector and heapdump to analyze the issue. It turned out we were accumulating event listeners without removing them. After fixing the listener cleanup and implementing proper garbage collection hints, memory usage stabilized.' },
  { speaker: 'HR', text: 'How do you handle environment configuration and deployment of Node.js applications?' },
  { speaker: 'Candidate', text: 'I use dotenv for local development with different .env files per environment. For deployment, I use Docker containers with multi-stage builds to keep the image small. Configuration is injected via environment variables in the container orchestrator. I have used both Kubernetes and AWS ECS for orchestration.' },
];

let currentIndex = 0;

export function resetMockInterview() {
  currentIndex = 0;
}

export function getNextMockSegment(): MockSegment | null {
  if (currentIndex >= mockInterview.length) return null;
  const segment = mockInterview[currentIndex];
  currentIndex++;
  return segment;
}

export function getTotalSegments(): number {
  return mockInterview.length;
}
