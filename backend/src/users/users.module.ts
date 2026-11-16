import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReferenceModule } from '../reference/reference.module';
import { User, UserSchema } from './schemas/user.schema';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    ReferenceModule, // exports the Country model used to validate preferredCurrency
  ],
  controllers: [UsersController],
  providers: [UsersService],
  // Other modules: import UsersModule, then @InjectModel(User.name) works for them too
  exports: [MongooseModule, UsersService],
})
export class UsersModule {}
