/* Chạy một tiến trình trên máy phát triển: npm run portal, npm run staff. Trên máy chủ thì đặt APP rồi chạy thẳng node main.ts. */
process.env.APP = process.argv[2]; await import('../main.ts');
