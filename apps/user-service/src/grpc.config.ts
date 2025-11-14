import { join } from 'path';

export const grpcConfig = {
  transport: 'grpc',
  options: {
    package: String(process.env.USER_SERVICE_PKG),
    protoPath: join(__dirname, '../../../libs/proto/user.proto'),
    url: String(process.env.USER_SERVICE_URL),
  },
};
