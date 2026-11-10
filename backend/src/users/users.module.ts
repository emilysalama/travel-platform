import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  // Other modules: import UsersModule, then @InjectModel(User.name) works for them too
  exports: [MongooseModule],
})
export class UsersModule {}
