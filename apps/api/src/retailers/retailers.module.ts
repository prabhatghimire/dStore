import { Module } from '@nestjs/common';
import { KhataModule } from '../khata/khata.module';
import { MeProfileController, RetailersController } from './retailers.controller';
import { RetailersService } from './retailers.service';

@Module({
  imports: [KhataModule],
  controllers: [RetailersController, MeProfileController],
  providers: [RetailersService],
  exports: [RetailersService],
})
export class RetailersModule {}
